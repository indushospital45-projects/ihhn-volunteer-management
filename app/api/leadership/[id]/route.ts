import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { leadershipPatchSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getAssignment } from "@/lib/data/leadership";
import { todayIso } from "@/lib/format";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, leadershipPatchSchema);
  const a = await getAssignment(id);
  if (!a) throw notFound("Management role");
  if (!canManageUnit(user, a.chapter_id, a.sub_chapter_id)) throw forbidden();
  const info = await queryOne<{ volunteer: string; role: string }>(
    "SELECT v.full_name AS volunteer, r.name AS role FROM volunteers v, leadership_roles r WHERE v.id = $1 AND r.id = $2",
    [a.volunteer_id, a.role_id],
  );
  if (d.action === "end") {
    if (a.status === "ended") throw new ApiError(409, "This assignment has already ended.");
    const end = d.end_date ?? todayIso();
    if (end < a.start_date) throw new ApiError(422, "End date cannot be before the start date.", { end_date: "Before start date" });
    await query("UPDATE leadership_assignments SET status = 'ended', end_date = $2, notes = COALESCE($3, notes) WHERE id = $1", [id, end, d.notes]);
    await audit(user, { action: "end", entityType: "leadership", entityId: id, chapterId: a.chapter_id, subChapterId: a.sub_chapter_id, summary: `Ended ${info?.volunteer}'s management role as ${info?.role}` });
  } else {
    const start = d.start_date ?? a.start_date;
    if (a.end_date && a.end_date < start) throw new ApiError(422, "Start date cannot be after the end date.", { start_date: "After end date" });
    await query("UPDATE leadership_assignments SET start_date = $2, notes = $3 WHERE id = $1", [id, start, d.notes]);
    await audit(user, { action: "update", entityType: "leadership", entityId: id, chapterId: a.chapter_id, subChapterId: a.sub_chapter_id, summary: `Updated ${info?.volunteer}'s ${info?.role} management role` });
  }
  return { ok: true };
});

// Removes an assignment entered by mistake. To record that someone stepped down, end the role instead.
export const DELETE = routeWithId(async ({ user, id }) => {
  const a = await getAssignment(id);
  if (!a) throw notFound("Management role");
  if (!canManageUnit(user, a.chapter_id, a.sub_chapter_id)) throw forbidden();
  await transaction(async (client) => {
    const { rows } = await client.query<{ volunteer: string; role: string }>(
      `DELETE FROM leadership_assignments la USING volunteers v, leadership_roles r
        WHERE la.id = $1 AND v.id = la.volunteer_id AND r.id = la.role_id
        RETURNING v.full_name AS volunteer, r.name AS role`,
      [id],
    );
    if (!rows[0]) throw notFound("Management role");
    await audit(user, { action: "delete", entityType: "leadership", entityId: id, chapterId: a.chapter_id, subChapterId: a.sub_chapter_id, summary: `Deleted ${rows[0].volunteer}'s ${rows[0].role} management role (${a.start_date} – ${a.end_date ?? "present"})` }, client);
  });
  return { ok: true };
});
