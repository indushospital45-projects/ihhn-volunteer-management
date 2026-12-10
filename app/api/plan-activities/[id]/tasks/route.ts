import { routeWithId, forbidden, notFound, ApiError } from "@/lib/api";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getActivityRecord, planAccess } from "@/lib/data/program-plans";
import { checkAssignees } from "@/lib/data/task-rules";
import { monthEnd, monthLabel, planMonthStart } from "@/lib/constants";

/**
 * Creates normal tasks from a plan activity: one task per unit (main chapter or sub-chapter) assigned to the
 * activity's tagged volunteers in that unit, plus an unassigned task for each tagged chapter / sub-chapter team.
 * Only units the user manages are included; a unit that already has a task from this activity is skipped.
 */
export const POST = routeWithId(async ({ user, id }) => {
  const a = await getActivityRecord(id);
  if (!a) throw notFound("Activity");
  if (a.program_archived) throw new ApiError(409, "This program is archived.");
  if (a.status === "completed" || a.status === "skipped") throw new ApiError(409, "This activity is already completed or skipped.");
  const access = await planAccess(user, a.program_id);
  if (!access.tag) throw forbidden("You can create tasks only for programs linked to your affiliation or chapter.");

  const tags = await query<{ volunteer_id: string | null; chapter_id: string; sub_chapter_id: string | null; status: string | null }>(
    `SELECT DISTINCT t.volunteer_id,
            COALESCE(t.chapter_id, ts.chapter_id, tv.chapter_id) AS chapter_id,
            CASE WHEN t.volunteer_id IS NOT NULL THEN tv.sub_chapter_id ELSE t.sub_chapter_id END AS sub_chapter_id,
            tv.status
       FROM program_plan_assignees t
       LEFT JOIN volunteers tv ON tv.id = t.volunteer_id LEFT JOIN sub_chapters ts ON ts.id = t.sub_chapter_id
      WHERE t.activity_id = $1`,
    [id],
  );
  // group by unit
  const units = new Map<string, { chapterId: string; subChapterId: string | null; volunteers: string[] }>();
  for (const t of tags) {
    if (!canManageUnit(user, t.chapter_id, t.sub_chapter_id)) continue;
    if (t.volunteer_id && t.status !== "active") continue;
    const key = `${t.chapter_id}:${t.sub_chapter_id ?? ""}`;
    if (!units.has(key)) units.set(key, { chapterId: t.chapter_id, subChapterId: t.sub_chapter_id, volunteers: [] });
    if (t.volunteer_id) units.get(key)!.volunteers.push(t.volunteer_id);
  }
  if (!units.size) throw new ApiError(422, "Tag volunteers or teams in your affiliation or chapter on this activity first.");

  const monthStart = planMonthStart(a.start_month, a.month_no);
  const due = a.due_date ?? monthEnd(monthStart);
  const description = [
    a.description,
    a.target ? `Target: ${a.target}` : null,
    `From the ${a.program_name} program plan – month ${a.month_no} (${monthLabel(monthStart)}).`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await transaction(async (client) => {
    let created = 0;
    let skipped = 0;
    for (const u of units.values()) {
      const exists = await queryOne(
        "SELECT 1 FROM tasks WHERE plan_activity_id = $1 AND chapter_id = $2 AND sub_chapter_id IS NOT DISTINCT FROM $3::uuid",
        [id, u.chapterId, u.subChapterId],
        client,
      );
      if (exists) {
        skipped++;
        continue;
      }
      const problem = await checkAssignees(u.volunteers, u.chapterId, u.subChapterId, client);
      if (problem) throw new ApiError(422, problem);
      const status = a.status === "in_progress" ? "in_progress" : "todo";
      const row = await queryOne<{ id: string }>(
        `INSERT INTO tasks(title, description, chapter_id, sub_chapter_id, program_id, plan_activity_id, priority, status, progress,
                           due_date, assigned_by, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,'medium',$7,$8,$9,$10,$10,$10) RETURNING id`,
        [a.title, description, u.chapterId, u.subChapterId, a.program_id, id, status, status === "in_progress" ? a.progress : 0, due, user.id],
        client,
      );
      if (u.volunteers.length) {
        await query("INSERT INTO task_assignees(task_id, volunteer_id, assigned_by) SELECT $1, unnest($2::uuid[]), $3", [row!.id, u.volunteers, user.id], client);
      }
      await query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'created',$3)", [row!.id, user.id, `Task created from the ${a.program_name} program plan`], client);
      await audit(user, { action: "create", entityType: "task", entityId: row!.id, chapterId: u.chapterId, subChapterId: u.subChapterId, summary: `Created task "${a.title}" from the ${a.program_name} plan` }, client);
      created++;
    }
    if (!created) throw new ApiError(409, "Tasks from this activity already exist for your units.");
    await audit(user, { action: "update", entityType: "program_plan", entityId: a.program_id, summary: `Created ${created} task${created === 1 ? "" : "s"} from activity "${a.title}"` }, client);
    return { created, skipped };
  });
  return result;
});
