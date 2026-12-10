import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { planActivitySchema } from "@/lib/validation";
import { queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { checkActivityValues, getPlan, planAccess, syncTags } from "@/lib/data/program-plans";

/** Adds an activity to the program's plan (administrators; chapter leads on programs linked to their chapter). */
export const POST = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, planActivitySchema);
  const program = await queryOne<{ name: string; is_archived: boolean }>("SELECT name, is_archived FROM programs WHERE id = $1", [id]);
  if (!program) throw notFound("Program");
  if (program.is_archived) throw new ApiError(409, "This program is archived. Restore it before adding activities.");
  const access = await planAccess(user, id);
  if (!access.editActivities) throw forbidden("You can add plan activities only on programs linked to your affiliation.");
  const plan = await getPlan(id);
  if (!plan) throw new ApiError(409, "Set up the program's plan first.");
  const progress = d.status === "completed" ? 100 : d.progress;

  const activityId = await transaction(async (client) => {
    await checkActivityValues(client, { programId: id, startMonth: plan.start_month, durationMonths: plan.duration_months, monthNo: d.month_no, workAreaId: d.work_area_id, dueDate: d.due_date });
    const row = await queryOne<{ id: string }>(
      `INSERT INTO program_plan_activities(program_id, month_no, title, description, work_area_id, target, due_date, status, progress, notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING id`,
      [id, d.month_no, d.title, d.description, d.work_area_id, d.target, d.due_date, d.status, progress, d.notes, user.id],
      client,
    );
    await audit(user, { action: "create", entityType: "program_plan", entityId: id, summary: `Added activity "${d.title}" to month ${d.month_no} of the ${program.name} plan` }, client);
    if (d.tags.length) {
      await syncTags(client, user, { programId: id, programName: program.name, activityId: row!.id, activityTitle: d.title, desired: d.tags });
    }
    return row!.id;
  });
  return { id: activityId };
});
