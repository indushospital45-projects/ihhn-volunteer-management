import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { taskSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { resolveUnit } from "@/lib/data/units";
import { checkAssignees } from "@/lib/data/task-rules";

export const POST = route(async ({ req, user }) => {
  const d = await parseJson(req, taskSchema);
  if (d.start_date && d.due_date && d.due_date < d.start_date) throw new ApiError(422, "Due date cannot be before the start date.", { due_date: "Before start date" });
  if (!(await resolveUnit(d.chapter_id, d.sub_chapter_id))) throw new ApiError(422, "The sub-chapter does not belong to the selected main chapter.", { sub_chapter_id: "Not part of this chapter" });
  if (!canManageUnit(user, d.chapter_id, d.sub_chapter_id)) throw forbidden("You can only create tasks for your own chapter or sub-chapter.");
  const assigneeProblem = await checkAssignees(d.assignee_ids, d.chapter_id, d.sub_chapter_id);
  if (assigneeProblem) throw new ApiError(422, assigneeProblem, { assignee_ids: assigneeProblem });

  const id = await transaction(async (client) => {
    const row = await queryOne<{ id: string }>(
      `INSERT INTO tasks(title, description, chapter_id, sub_chapter_id, program_id, priority, status, progress, start_date, due_date,
                         completed_at, assigned_by, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, CASE WHEN $7 = 'completed' THEN now() END, $11, $11, $11) RETURNING id`,
      [d.title, d.description, d.chapter_id, d.sub_chapter_id, d.program_id, d.priority, d.status, d.status === "completed" ? 100 : 0, d.start_date, d.due_date, user.id],
      client,
    );
    const taskId = row!.id;
    if (d.assignee_ids.length) {
      await query("INSERT INTO task_assignees(task_id, volunteer_id, assigned_by) SELECT $1, unnest($2::uuid[]), $3", [taskId, Array.from(new Set(d.assignee_ids)), user.id], client);
    }
    await query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'created',$3)", [taskId, user.id, "Task created"], client);
    await audit(user, { action: "create", entityType: "task", entityId: taskId, chapterId: d.chapter_id, subChapterId: d.sub_chapter_id, summary: `Created task "${d.title}"` }, client);
    return taskId;
  });
  return { id };
});
