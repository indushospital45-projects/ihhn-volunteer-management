import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { subChapterPatchSchema } from "@/lib/validation";
import { canManageChapter, canManageSubChapter } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";

const FIELDS = ["chapter_id", "name", "country", "city", "region", "whatsapp_group_link", "description", "email", "phone", "established_year", "is_active"] as const;

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const data = await parseJson(req, subChapterPatchSchema);
  const before = await queryOne<Record<string, unknown> & { chapter_id: string }>(`SELECT ${FIELDS.join(", ")} FROM sub_chapters WHERE id = $1`, [id]);
  if (!before) throw notFound("Chapter");
  if (!canManageSubChapter(user, before.chapter_id, id)) throw forbidden();
  const moving = data.chapter_id !== undefined && data.chapter_id !== before.chapter_id;
  if (moving || data.is_active !== undefined) {
    // Moving / (de)activating requires authority over the parent chapter (and the destination chapter).
    if (!canManageChapter(user, before.chapter_id) || (moving && !canManageChapter(user, data.chapter_id!))) {
      throw forbidden("Only the affiliation lead or an administrator can move or deactivate a chapter.");
    }
  }
  if (data.is_active === false) {
    const active = await queryOne<{ n: number }>("SELECT count(*) AS n FROM volunteers WHERE sub_chapter_id = $1 AND status <> 'inactive'", [id]);
    if (active && active.n > 0) {
      throw forbidden(`This chapter still has ${active.n} active volunteer(s). Move or deactivate them first.`);
    }
  }
  const b = new SqlBuilder();
  const sets = FIELDS.filter((k) => data[k] !== undefined).map((k) => `${k} = ${b.p(data[k])}`);
  if (sets.length) await query(`UPDATE sub_chapters SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params);
  const action = data.is_active === false ? "deactivate" : data.is_active === true && before.is_active === false ? "reactivate" : "update";
  await audit(user, {
    action,
    entityType: "sub_chapter",
    entityId: id,
    chapterId: (data.chapter_id ?? before.chapter_id) as string,
    subChapterId: id,
    summary: `${action === "update" ? "Updated" : action === "deactivate" ? "Deactivated" : "Reactivated"} sub-chapter ${String(data.name ?? before.name)}`,
    changes: diff(before, data as Record<string, unknown>),
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  const sub = await queryOne<{ chapter_id: string }>("SELECT chapter_id FROM sub_chapters WHERE id = $1", [id]);
  if (!sub) throw notFound("Chapter");
  if (!canManageChapter(user, sub.chapter_id)) throw forbidden("Only the affiliation lead or an administrator can delete a chapter.");
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "sub_chapters", id, "sub-chapter", [
      ["SELECT 1 FROM volunteers WHERE sub_chapter_id = $1", ["volunteer", "volunteers"]],
      ["SELECT 1 FROM tasks WHERE sub_chapter_id = $1", ["task", "tasks"]],
      ["SELECT 1 FROM leadership_assignments WHERE sub_chapter_id = $1", ["management record", "management records"]],
      ["SELECT 1 FROM program_associations WHERE sub_chapter_id = $1", ["program link", "program links"]],
      ["SELECT 1 FROM user_scopes WHERE sub_chapter_id = $1", ["user access scope", "user access scopes"]],
      ["SELECT 1 FROM unit_members WHERE sub_chapter_id = $1", ["chapter member", "chapter members"]],
    ], "Deactivate the chapter instead to keep its history.");
    const { rows } = await client.query<{ name: string }>("DELETE FROM sub_chapters WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "sub_chapter", entityId: id, chapterId: sub.chapter_id, summary: `Deleted chapter ${rows[0].name}` }, client);
  });
  return { ok: true };
});
