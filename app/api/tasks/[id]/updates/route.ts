import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { taskUpdateSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne } from "@/lib/db";

export const POST = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, taskUpdateSchema);
  const t = await queryOne<{ chapter_id: string; sub_chapter_id: string | null }>("SELECT chapter_id, sub_chapter_id FROM tasks WHERE id = $1", [id]);
  if (!t) throw notFound("Task");
  if (!canManageUnit(user, t.chapter_id, t.sub_chapter_id)) throw forbidden();
  await query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'comment',$3)", [id, user.id, d.body]);
  await query("UPDATE tasks SET updated_at = now(), updated_by = $2 WHERE id = $1", [id, user.id]);
  return { ok: true };
});
