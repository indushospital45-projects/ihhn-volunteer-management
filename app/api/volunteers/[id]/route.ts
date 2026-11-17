import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { volunteerSchema } from "@/lib/validation";
import { canManageUnit, canViewDob } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";
import { findDuplicates, updateVolunteerRow } from "@/lib/data/volunteers";
import { resolveUnit } from "@/lib/data/units";

const patchSchema = volunteerSchema.partial();

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, patchSchema);
  const before = await queryOne<Record<string, unknown> & { chapter_id: string; sub_chapter_id: string | null; full_name: string; email: string | null; phone: string | null; date_of_birth: string | null }>(
    `SELECT full_name, email, phone_code, phone, chapter_id, sub_chapter_id, city, designation, profession, date_of_birth,
            start_date, status, onboarding_status, skills, current_responsibilities, notes
       FROM volunteers WHERE id = $1`,
    [id],
  );
  if (!before) throw notFound("Volunteer");
  if (!canManageUnit(user, before.chapter_id, before.sub_chapter_id)) throw forbidden();
  if (!canViewDob(user)) delete d.date_of_birth;
  if (d.date_of_birth && d.date_of_birth > new Date().toISOString().slice(0, 10)) {
    throw new ApiError(422, "Date of birth cannot be in the future.", { date_of_birth: "Cannot be in the future" });
  }

  const chapterId = d.chapter_id ?? before.chapter_id;
  const subId = d.sub_chapter_id !== undefined ? d.sub_chapter_id : d.chapter_id && d.chapter_id !== before.chapter_id ? null : before.sub_chapter_id;
  if (chapterId !== before.chapter_id || subId !== before.sub_chapter_id) {
    if (!(await resolveUnit(chapterId, subId))) throw new ApiError(422, "The sub-chapter does not belong to the selected main chapter.", { sub_chapter_id: "Not part of this chapter" });
    if (!canManageUnit(user, chapterId, subId)) throw forbidden("You cannot move a volunteer to a unit you do not manage.");
    const leads = await queryOne<{ n: number }>("SELECT count(*) AS n FROM leadership_assignments WHERE volunteer_id = $1 AND status = 'active'", [id]);
    if (leads && leads.n > 0) throw new ApiError(409, "End this volunteer's active leadership assignments before moving them to another unit.");
    d.chapter_id = chapterId;
    d.sub_chapter_id = subId;
  }
  if (d.status === "inactive" && before.status !== "inactive") {
    const leads = await queryOne<{ n: number }>("SELECT count(*) AS n FROM leadership_assignments WHERE volunteer_id = $1 AND status = 'active'", [id]);
    if (leads && leads.n > 0) throw new ApiError(409, "End this volunteer's active leadership assignments before deactivating them.");
  }

  const merged = {
    full_name: d.full_name ?? before.full_name,
    email: d.email !== undefined ? d.email : before.email,
    phone: d.phone !== undefined ? d.phone : before.phone,
    date_of_birth: d.date_of_birth !== undefined ? d.date_of_birth : before.date_of_birth,
  };
  const dups = (await findDuplicates(merged, id)).filter((x) => x.reason === "Same email");
  if (dups.length) throw new ApiError(409, `Another volunteer already uses this email (${dups[0].volunteer_code}).`, { email: "Already in use" });

  await transaction(async (client) => {
    await updateVolunteerRow(client, user, id, d);
    if (d.status === "inactive" && before.status !== "inactive") {
      await client.query("DELETE FROM task_assignees ta USING tasks t WHERE ta.task_id = t.id AND ta.volunteer_id = $1 AND t.status IN ('todo','in_progress','blocked')", [id]);
    }
    const { program_ids: _ignored, ...fields } = d;
    void _ignored;
    const action = d.status === "inactive" && before.status !== "inactive" ? "deactivate" : d.status && before.status === "inactive" && d.status !== "inactive" ? "reactivate" : "update";
    await audit(
      user,
      {
        action,
        entityType: "volunteer",
        entityId: id,
        chapterId: chapterId,
        subChapterId: subId,
        summary: `${action === "update" ? "Updated" : action === "deactivate" ? "Deactivated" : "Reactivated"} volunteer ${merged.full_name}`,
        changes: diff(before, fields as Record<string, unknown>),
      },
      client,
    );
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  const v = await queryOne<{ chapter_id: string; sub_chapter_id: string | null }>("SELECT chapter_id, sub_chapter_id FROM volunteers WHERE id = $1", [id]);
  if (!v) throw notFound("Volunteer");
  if (!canManageUnit(user, v.chapter_id, v.sub_chapter_id)) throw forbidden();
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "volunteers", id, "volunteer", [
      ["SELECT 1 FROM leadership_assignments WHERE volunteer_id = $1", ["leadership record", "leadership records"]],
      ["SELECT 1 FROM task_assignees WHERE volunteer_id = $1", ["task assignment", "task assignments"]],
      ["SELECT 1 FROM programs WHERE coordinator_volunteer_id = $1", ["program they coordinate", "programs they coordinate"]],
    ], "Deactivate the volunteer instead to keep their history.");
    // Program participation rows are removed with the volunteer (ON DELETE CASCADE).
    const { rows } = await client.query<{ full_name: string; volunteer_code: string }>("DELETE FROM volunteers WHERE id = $1 RETURNING full_name, volunteer_code", [id]);
    await audit(user, { action: "delete", entityType: "volunteer", entityId: id, chapterId: v.chapter_id, subChapterId: v.sub_chapter_id, summary: `Deleted volunteer ${rows[0].full_name} (${rows[0].volunteer_code})` }, client);
  });
  return { ok: true };
});
