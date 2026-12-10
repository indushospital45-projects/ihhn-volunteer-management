import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { unitMemberPatchSchema } from "@/lib/validation";
import { query, queryOne } from "@/lib/db";
import { audit, diff } from "@/lib/audit";
import { canManageMember, getUnitMember, memberEntityType } from "@/lib/data/unit-members";
import { MEMBER_TYPE_LABELS } from "@/lib/constants";

// One membership of an affiliation or a chapter (table unit_members). The path keeps its original name.

const today = () => new Date().toISOString().slice(0, 10);
const forbiddenFor = (level: string) =>
  forbidden(level === "affiliation" ? "Only administrators and the Affiliation Lead can manage affiliation members." : "You can only manage members of chapters you lead.");

/** Edit a membership, or end it ({ end: true }): the row is kept as history with status Former. */
export const PATCH = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, unitMemberPatchSchema);
  const before = await getUnitMember(id);
  if (!before) throw notFound("Member");
  if (!canManageMember(user, before)) throw forbiddenFor(before.level);
  const unitAudit = { entityType: memberEntityType(before.level), entityId: id, chapterId: before.chapter_id, subChapterId: before.sub_chapter_id };

  if (d.end) {
    if (before.status === "former") throw new ApiError(409, `${before.full_name}'s membership has already ended.`);
    const end = d.end_date ?? today();
    if (before.start_date && end < before.start_date) throw new ApiError(422, "The end date cannot be before the start date.", { end_date: "Before the start date" });
    await query("UPDATE unit_members SET status = 'former', end_date = $2, updated_by = $3 WHERE id = $1", [id, end, user.id]);
    await audit(user, {
      action: "end",
      ...unitAudit,
      summary: `Ended ${before.full_name}'s ${MEMBER_TYPE_LABELS[before.member_type]} membership of ${before.unit_name}`,
      changes: { status: { from: "active", to: "former" }, end_date: { from: before.end_date, to: end } },
    });
    return { ok: true };
  }

  const changes: Record<string, unknown> = {};
  for (const k of ["member_type", "position", "start_date", "end_date", "status", "notes"] as const) {
    if (d[k] !== undefined) changes[k] = d[k];
  }
  const merged = { ...before, ...changes } as typeof before;
  if (merged.start_date && merged.end_date && merged.end_date < merged.start_date) {
    throw new ApiError(422, "The end date cannot be before the start date.", { end_date: "Before the start date" });
  }
  if (merged.status === "former" && !merged.end_date) changes.end_date = merged.end_date = today();
  if (merged.status === "active" && merged.end_date && merged.end_date < today()) {
    throw new ApiError(422, "An active membership cannot have an end date in the past. Choose Former or clear the end date.", { end_date: "In the past" });
  }
  if (merged.status === "active") {
    const unitCol = before.level === "affiliation" ? "chapter_id" : "sub_chapter_id";
    const clash = await queryOne(
      `SELECT 1 FROM unit_members WHERE volunteer_id = $1 AND ${unitCol} = $2 AND member_type = $3 AND status = 'active' AND id <> $4`,
      [before.volunteer_id, before.unit_id, merged.member_type, id],
    );
    if (clash) {
      throw new ApiError(409, `${before.full_name} already has an active ${MEMBER_TYPE_LABELS[merged.member_type]} membership in ${before.unit_name}.`, { member_type: "Already a member" });
    }
  }
  const keys = Object.keys(changes);
  if (keys.length) {
    await query(
      `UPDATE unit_members SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")}, updated_by = $${keys.length + 2} WHERE id = $1`,
      [id, ...keys.map((k) => changes[k]), user.id],
    );
  }
  await audit(user, {
    action: "update",
    ...unitAudit,
    summary: `Updated ${before.full_name}'s ${MEMBER_TYPE_LABELS[merged.member_type]} membership of ${before.unit_name}`,
    changes: diff(before as unknown as Record<string, unknown>, changes),
  });
  return { ok: true };
});

/** Delete a membership entry (for mistakes; End keeps the history instead). The volunteer is kept. */
export const DELETE = routeWithId(async ({ user, id }) => {
  const m = await getUnitMember(id);
  if (!m) throw notFound("Member");
  if (!canManageMember(user, m)) throw forbiddenFor(m.level);
  await query("DELETE FROM unit_members WHERE id = $1", [id]);
  await audit(user, {
    action: "delete",
    entityType: memberEntityType(m.level),
    entityId: id,
    chapterId: m.chapter_id,
    subChapterId: m.sub_chapter_id,
    summary: `Deleted ${m.full_name}'s ${MEMBER_TYPE_LABELS[m.member_type]} membership of ${m.unit_name}`,
  });
  return { ok: true };
});
