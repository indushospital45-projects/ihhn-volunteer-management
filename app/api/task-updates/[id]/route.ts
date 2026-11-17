import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { taskUpdateSchema } from "@/lib/validation";
import { canManageUnit, isGlobal, type SessionUser } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";

interface UpdateRow {
  task_id: string;
  kind: string;
  user_id: string | null;
  body: string | null;
  chapter_id: string;
  sub_chapter_id: string | null;
  title: string;
}

/** Only written comments can change; automatic history entries (status, assignment…) are fixed. */
async function loadEditable(user: SessionUser, id: string): Promise<UpdateRow> {
  const u = await queryOne<UpdateRow>(
    `SELECT tu.task_id, tu.kind, tu.user_id, tu.body, t.chapter_id, t.sub_chapter_id, t.title
       FROM task_updates tu JOIN tasks t ON t.id = tu.task_id WHERE tu.id = $1`,
    [id],
  );
  if (!u) throw notFound("Update");
  if (!canManageUnit(user, u.chapter_id, u.sub_chapter_id)) throw forbidden();
  if (u.kind !== "comment") throw new ApiError(409, "Automatic history entries cannot be edited or deleted.");
  if (u.user_id !== user.id && !isGlobal(user)) throw forbidden("You can only change your own updates.");
  return u;
}

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const { body } = await parseJson(req, taskUpdateSchema);
  const u = await loadEditable(user, id);
  await transaction(async (client) => {
    await query("UPDATE task_updates SET body = $2 WHERE id = $1", [id, body], client);
    await audit(user, { action: "update", entityType: "task", entityId: u.task_id, chapterId: u.chapter_id, subChapterId: u.sub_chapter_id, summary: `Edited an update on task "${u.title}"`, changes: { body: { from: u.body, to: body } } }, client);
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  const u = await loadEditable(user, id);
  await transaction(async (client) => {
    await query("DELETE FROM task_updates WHERE id = $1", [id], client);
    await audit(user, { action: "delete", entityType: "task", entityId: u.task_id, chapterId: u.chapter_id, subChapterId: u.sub_chapter_id, summary: `Deleted an update on task "${u.title}": ${(u.body ?? "").slice(0, 200)}` }, client);
  });
  return { ok: true };
});
