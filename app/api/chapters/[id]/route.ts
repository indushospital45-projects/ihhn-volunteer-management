import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { chapterPatchSchema } from "@/lib/validation";
import { canManageChapter, canManageReference } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";

const FIELDS = ["name", "description", "email", "phone", "website", "established_year", "is_active"] as const;

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const data = await parseJson(req, chapterPatchSchema);
  const before = await queryOne<Record<string, unknown>>(`SELECT ${FIELDS.join(", ")} FROM chapters WHERE id = $1`, [id]);
  if (!before) throw notFound("Affiliation");
  if (!canManageChapter(user, id)) throw forbidden();
  // (De)activating a main chapter is an administrator action.
  if (data.is_active !== undefined) {
    if (!canManageReference(user)) throw forbidden("Only administrators can deactivate or reactivate affiliations.");
  }
  if (data.is_active === false) {
    const open = await queryOne<{ n: number }>("SELECT count(*) AS n FROM sub_chapters WHERE chapter_id = $1 AND is_active", [id]);
    if (open && open.n > 0) {
      throw forbidden(`Deactivate its ${open.n} active chapter(s) first.`);
    }
  }
  const b = new SqlBuilder();
  const sets = FIELDS.filter((k) => data[k] !== undefined).map((k) => `${k} = ${b.p(data[k])}`);
  if (sets.length) await query(`UPDATE chapters SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params);
  const action = data.is_active === false ? "deactivate" : data.is_active === true && before.is_active === false ? "reactivate" : "update";
  await audit(user, {
    action,
    entityType: "chapter",
    entityId: id,
    chapterId: id,
    summary: `${action === "update" ? "Updated" : action === "deactivate" ? "Deactivated" : "Reactivated"} affiliation ${String(data.name ?? before.name)}`,
    changes: diff(before, data as Record<string, unknown>),
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can delete affiliations.");
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "chapters", id, "affiliation", [
      ["SELECT 1 FROM sub_chapters WHERE chapter_id = $1", ["sub-chapter", "sub-chapters"]],
      ["SELECT 1 FROM volunteers WHERE chapter_id = $1", ["volunteer", "volunteers"]],
      ["SELECT 1 FROM tasks WHERE chapter_id = $1", ["task", "tasks"]],
      ["SELECT 1 FROM leadership_assignments WHERE chapter_id = $1", ["management record", "management records"]],
      ["SELECT 1 FROM program_associations WHERE chapter_id = $1", ["program link", "program links"]],
      ["SELECT 1 FROM user_scopes WHERE chapter_id = $1", ["user access scope", "user access scopes"]],
      ["SELECT 1 FROM unit_members WHERE chapter_id = $1", ["affiliation member", "affiliation members"]],
    ], "Deactivate the affiliation instead to keep its history.");
    const { rows } = await client.query<{ name: string }>("DELETE FROM chapters WHERE id = $1 RETURNING name", [id]);
    // The chapter row is gone, so the audit entry cannot reference it by chapter_id.
    await audit(user, { action: "delete", entityType: "chapter", entityId: id, summary: `Deleted affiliation ${rows[0].name}` }, client);
  });
  return { ok: true };
});
