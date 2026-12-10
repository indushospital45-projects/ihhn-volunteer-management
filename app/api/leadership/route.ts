import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { leadershipSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { checkAssignmentRules } from "@/lib/data/leadership";
import { resolveUnit } from "@/lib/data/units";

export const POST = route(async ({ req, user }) => {
  const d = await parseJson(req, leadershipSchema);
  if (!(await resolveUnit(d.chapter_id, d.sub_chapter_id))) {
    throw new ApiError(422, "The chapter does not belong to the selected affiliation.", { sub_chapter_id: "Not part of this affiliation" });
  }
  if (!canManageUnit(user, d.chapter_id, d.sub_chapter_id)) throw forbidden("You can only assign management roles within your own affiliation or chapter.");
  const problem = await checkAssignmentRules(d);
  if (problem) throw new ApiError(422, problem);
  const id = await transaction(async (client) => {
    const row = await queryOne<{ id: string }>(
      `INSERT INTO leadership_assignments(volunteer_id, role_id, chapter_id, sub_chapter_id, start_date, notes, created_by)
       VALUES ($1,$2,$3,$4,COALESCE($5::date, current_date),$6,$7) RETURNING id`,
      [d.volunteer_id, d.role_id, d.chapter_id, d.sub_chapter_id, d.start_date, d.notes, user.id],
      client,
    );
    const info = await queryOne<{ volunteer: string; role: string }>(
      "SELECT v.full_name AS volunteer, r.name AS role FROM volunteers v, leadership_roles r WHERE v.id = $1 AND r.id = $2",
      [d.volunteer_id, d.role_id],
      client,
    );
    await audit(
      user,
      { action: "assign", entityType: "leadership", entityId: row!.id, chapterId: d.chapter_id, subChapterId: d.sub_chapter_id, summary: `Assigned management role: ${info?.volunteer} as ${info?.role}` },
      client,
    );
    return row!.id;
  });
  return { id };
});
