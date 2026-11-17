import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { volunteerSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { findDuplicates, insertVolunteer } from "@/lib/data/volunteers";
import { resolveUnit } from "@/lib/data/units";
import { z } from "zod";

const createSchema = volunteerSchema.extend({ confirm_not_duplicate: z.boolean().optional() });

export const POST = route(async ({ req, user }) => {
  const d = await parseJson(req, createSchema);
  if (d.date_of_birth && d.date_of_birth > new Date().toISOString().slice(0, 10)) {
    throw new ApiError(422, "Date of birth cannot be in the future.", { date_of_birth: "Cannot be in the future" });
  }
  const unit = await resolveUnit(d.chapter_id, d.sub_chapter_id);
  if (!unit) throw new ApiError(422, "The sub-chapter does not belong to the selected main chapter.", { sub_chapter_id: "Not part of this chapter" });
  if (!canManageUnit(user, d.chapter_id, d.sub_chapter_id)) throw forbidden("You can only add volunteers to your own chapter or sub-chapter.");

  const dups = await findDuplicates(d);
  const hardDup = dups.find((x) => x.reason === "Same email");
  if (hardDup) throw new ApiError(409, `A volunteer with this email already exists (${hardDup.volunteer_code} – ${hardDup.full_name}).`, { email: "Already in use" });
  if (dups.length && !d.confirm_not_duplicate) {
    return Response.json({ error: "Possible duplicate found.", duplicates: dups.map(({ email: _e, ...r }) => r) }, { status: 409 });
  }

  const created = await transaction(async (client) => {
    const row = await insertVolunteer(client, user, d);
    await audit(
      user,
      { action: "create", entityType: "volunteer", entityId: row.id, chapterId: d.chapter_id, subChapterId: d.sub_chapter_id, summary: `Added volunteer ${d.full_name} (${row.volunteer_code})` },
      client,
    );
    return row;
  });
  return created;
});
