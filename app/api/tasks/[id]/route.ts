import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { taskPatchSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { lockAndCheckDependents } from "@/lib/delete";
import { resolveUnit } from "@/lib/data/units";
import { checkAssignees } from "@/lib/data/task-rules";
import { TASK_STATUS_LABELS, type TaskStatus } from "@/lib/constants";

const FIELDS = ["title", "description", "chapter_id", "sub_chapter_id", "program_id", "priority", "status", "start_date", "due_date", "progress"] as const;

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, taskPatchSchema);
  const t = await queryOne<{
    title: string;
    chapter_id: string;
    sub_chapter_id: string | null;
    status: TaskStatus;
    progress: number;
    start_date: string | null;
    due_date: string | null;
  }>("SELECT title, chapter_id, sub_chapter_id, status, progress, start_date, due_date FROM tasks WHERE id = $1", [id]);
  if (!t) throw notFound("Task");
  if (!canManageUnit(user, t.chapter_id, t.sub_chapter_id)) throw forbidden();

  const chapterId = d.chapter_id ?? t.chapter_id;
  const subId = d.sub_chapter_id !== undefined ? d.sub_chapter_id : d.chapter_id && d.chapter_id !== t.chapter_id ? null : t.sub_chapter_id;
  const moving = chapterId !== t.chapter_id || subId !== t.sub_chapter_id;
  if (moving) {
    if (!(await resolveUnit(chapterId, subId))) throw new ApiError(422, "The sub-chapter does not belong to the selected main chapter.", { sub_chapter_id: "Not part of this chapter" });
    if (!canManageUnit(user, chapterId, subId)) throw forbidden("You cannot move a task to a unit you do not manage.");
    d.chapter_id = chapterId;
    d.sub_chapter_id = subId;
  }
  const start = d.start_date !== undefined ? d.start_date : t.start_date;
  const due = d.due_date !== undefined ? d.due_date : t.due_date;
  if (start && due && due < start) throw new ApiError(422, "Due date cannot be before the start date.", { due_date: "Before start date" });

  let assigneeIds: string[] | null = null;
  if (d.assignee_ids) {
    assigneeIds = Array.from(new Set(d.assignee_ids));
    const problem = await checkAssignees(assigneeIds, chapterId, subId);
    if (problem) throw new ApiError(422, problem, { assignee_ids: problem });
  } else if (moving) {
    const current = await query<{ volunteer_id: string }>("SELECT volunteer_id FROM task_assignees WHERE task_id = $1", [id]);
    const problem = await checkAssignees(current.map((c) => c.volunteer_id), chapterId, subId);
    if (problem) throw new ApiError(422, `Cannot move the task: ${problem} Update the assignees first.`);
  }
  if (d.status === "completed" && d.progress === undefined) d.progress = 100;

  await transaction(async (client) => {
    const b = new SqlBuilder();
    const sets = FIELDS.filter((k) => d[k] !== undefined).map((k) => `${k} = ${b.p(d[k])}`);
    if (d.status && d.status !== t.status) {
      sets.push(d.status === "completed" ? "completed_at = now()" : "completed_at = NULL");
    }
    sets.push(`updated_by = ${b.p(user.id)}`);
    await query(`UPDATE tasks SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params, client);

    const notes: string[] = [];
    if (d.status && d.status !== t.status) {
      notes.push(`Status: ${TASK_STATUS_LABELS[t.status]} → ${TASK_STATUS_LABELS[d.status]}`);
      await query("INSERT INTO task_updates(task_id, user_id, kind, body, meta) VALUES ($1,$2,'status',$3,$4)", [id, user.id, notes[notes.length - 1], JSON.stringify({ from: t.status, to: d.status })], client);
    }
    if (d.progress !== undefined && d.progress !== t.progress) {
      await query("INSERT INTO task_updates(task_id, user_id, kind, body, meta) VALUES ($1,$2,'progress',$3,$4)", [id, user.id, `Progress: ${t.progress}% → ${d.progress}%`, JSON.stringify({ from: t.progress, to: d.progress })], client);
    }
    if (assigneeIds) {
      const current = await query<{ volunteer_id: string }>("SELECT volunteer_id FROM task_assignees WHERE task_id = $1", [id], client);
      const cur = new Set(current.map((c) => c.volunteer_id));
      const added = assigneeIds.filter((x) => !cur.has(x));
      const removed = Array.from(cur).filter((x) => !assigneeIds!.includes(x));
      if (added.length || removed.length) {
        await query("DELETE FROM task_assignees WHERE task_id = $1 AND NOT (volunteer_id = ANY($2::uuid[]))", [id, assigneeIds], client);
        if (added.length) await query("INSERT INTO task_assignees(task_id, volunteer_id, assigned_by) SELECT $1, unnest($2::uuid[]), $3", [id, added, user.id], client);
        await query("UPDATE tasks SET assigned_by = $2 WHERE id = $1", [id, user.id], client);
        const names = await query<{ id: string; full_name: string }>("SELECT id, full_name FROM volunteers WHERE id = ANY($1::uuid[])", [[...added, ...removed]], client);
        const nm = (ids: string[]) => ids.map((x) => names.find((n) => n.id === x)?.full_name ?? "?").join(", ");
        const body = [added.length ? `Assigned: ${nm(added)}` : "", removed.length ? `Unassigned: ${nm(removed)}` : ""].filter(Boolean).join(" · ");
        notes.push(body);
        await query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'assignment',$3)", [id, user.id, body], client);
      }
    }
    const otherFields = FIELDS.filter((k) => !["status", "progress"].includes(k) && d[k] !== undefined);
    if (otherFields.length) {
      await query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'edited',$3)", [id, user.id, `Edited: ${otherFields.join(", ").replace(/_/g, " ")}`], client);
    }
    await audit(
      user,
      { action: "update", entityType: "task", entityId: id, chapterId, subChapterId: subId, summary: `Updated task "${d.title ?? t.title}"${notes.length ? " – " + notes.join("; ") : ""}` },
      client,
    );
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  const t = await queryOne<{ chapter_id: string; sub_chapter_id: string | null }>("SELECT chapter_id, sub_chapter_id FROM tasks WHERE id = $1", [id]);
  if (!t) throw notFound("Task");
  if (!canManageUnit(user, t.chapter_id, t.sub_chapter_id)) throw forbidden();
  await transaction(async (client) => {
    // Assignees and automatic history entries belong to the task and are removed with it;
    // progress updates written by people are kept as history.
    await lockAndCheckDependents(client, "tasks", id, "task", [
      ["SELECT 1 FROM task_updates WHERE task_id = $1 AND kind = 'comment'", ["progress update", "progress updates"]],
    ], "Delete those updates first, or set the task to Cancelled instead.");
    const { rows } = await client.query<{ title: string }>("DELETE FROM tasks WHERE id = $1 RETURNING title", [id]);
    await audit(user, { action: "delete", entityType: "task", entityId: id, chapterId: t.chapter_id, subChapterId: t.sub_chapter_id, summary: `Deleted task "${rows[0].title}"` }, client);
  });
  return { ok: true };
});
