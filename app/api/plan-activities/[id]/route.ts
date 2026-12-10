import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { planActivityPatchSchema } from "@/lib/validation";
import { query, SqlBuilder, transaction } from "@/lib/db";
import { audit, diff } from "@/lib/audit";
import {
  activityHasTagsOutside,
  activityTouchesUserSubs,
  checkActivityValues,
  getActivityRecord,
  planAccess,
  syncTags,
} from "@/lib/data/program-plans";

const FULL_FIELDS = ["month_no", "title", "description", "work_area_id", "target", "due_date"] as const;
const PROGRESS_FIELDS = ["status", "progress", "notes"] as const;

/**
 * Updates an activity.
 * - Administrators and chapter leads (programs linked to their chapter): every field and tags in their units.
 * - Sub-chapter leads: status / progress / notes of activities tagged to their sub-chapter or its volunteers,
 *   and tags within their sub-chapter.
 */
export const PATCH = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, planActivityPatchSchema);
  const a = await getActivityRecord(id);
  if (!a) throw notFound("Activity");
  if (a.program_archived) throw new ApiError(409, "This program is archived. Restore it before changing its plan.");
  const access = await planAccess(user, a.program_id);
  // Only values that actually change count (forms send every field they show).
  const changes = (k: (typeof FULL_FIELDS)[number] | (typeof PROGRESS_FIELDS)[number]) =>
    d[k] !== undefined && (d[k] ?? null) !== ((a as unknown as Record<string, unknown>)[k] ?? null);
  const wantsFull = FULL_FIELDS.some(changes);
  const wantsProgress = PROGRESS_FIELDS.some(changes);
  if (!access.editActivities) {
    if (wantsFull) throw forbidden(access.progressOnly ? "Chapter leads can update only the status, progress and notes of an activity." : undefined);
    if (wantsProgress && !access.progressOnly) throw forbidden();
    if (d.tags !== undefined && !access.tag) throw forbidden("You can tag people only on programs linked to your affiliation or chapter.");
  }

  // completed means 100 %; values not sent stay as they are
  const status = d.status ?? a.status;
  const progress = status === "completed" ? 100 : (d.progress ?? a.progress);
  const updates: Record<string, unknown> = {};
  for (const k of [...FULL_FIELDS, ...PROGRESS_FIELDS]) if (changes(k)) updates[k] = d[k];
  if (status !== a.status || progress !== a.progress) {
    updates.status = status;
    updates.progress = progress;
  }

  await transaction(async (client) => {
    await client.query("SELECT 1 FROM program_plan_activities WHERE id = $1 FOR UPDATE", [id]);
    await checkActivityValues(client, {
      programId: a.program_id,
      startMonth: a.start_month,
      durationMonths: a.duration_months,
      monthNo: (updates.month_no as number | undefined) ?? a.month_no,
      workAreaId: updates.work_area_id !== undefined ? (updates.work_area_id as string | null) : a.work_area_id,
      dueDate: updates.due_date !== undefined ? (updates.due_date as string | null) : a.due_date,
      previousWorkAreaId: a.work_area_id,
    });
    if (d.tags !== undefined) {
      await syncTags(client, user, { programId: a.program_id, programName: a.program_name, activityId: id, activityTitle: (updates.title as string) ?? a.title, desired: d.tags });
    }
    // Sub-chapter leads: checked after tagging, so a lead may tag their own team and update progress in one save.
    if (!access.editActivities && wantsProgress && !(await activityTouchesUserSubs(user, id, client))) {
      throw forbidden("You can update only activities tagged to your chapter or its volunteers.");
    }
    const keys = Object.keys(updates);
    if (keys.length) {
      const b = new SqlBuilder();
      const sets = keys.map((k) => `${k} = ${b.p(updates[k])}`);
      await query(`UPDATE program_plan_activities SET ${sets.join(", ")}, updated_by = ${b.p(user.id)} WHERE id = ${b.p(id)}`, b.params, client);
      const delta = diff(a as unknown as Record<string, unknown>, updates);
      if (Object.keys(delta).length) {
        const onlyProgress = Object.keys(delta).every((k) => (PROGRESS_FIELDS as readonly string[]).includes(k));
        await audit(
          user,
          {
            action: "update",
            entityType: "program_plan",
            entityId: a.program_id,
            summary: onlyProgress
              ? `Updated progress of "${a.title}" (${a.program_name} plan): ${status.replace("_", " ")}, ${progress}%`
              : `Updated activity "${(updates.title as string) ?? a.title}" in the ${a.program_name} plan`,
            changes: delta,
          },
          client,
        );
      }
    }
  });
  return { ok: true };
});

/** Administrators; chapter leads only when every tag on the activity is inside their chapter(s). */
export const DELETE = routeWithId(async ({ user, id }) => {
  const a = await getActivityRecord(id);
  if (!a) throw notFound("Activity");
  const access = await planAccess(user, a.program_id);
  if (!access.editActivities) throw forbidden("You cannot delete plan activities.");
  if (await activityHasTagsOutside(user, id)) throw forbidden("This activity is also tagged to people or teams outside your affiliation. Ask an administrator to delete it.");
  await transaction(async (client) => {
    const { rowCount } = await client.query("DELETE FROM program_plan_activities WHERE id = $1", [id]);
    if (!rowCount) throw notFound("Activity");
    await audit(user, { action: "delete", entityType: "program_plan", entityId: a.program_id, summary: `Deleted activity "${a.title}" (month ${a.month_no}) from the ${a.program_name} plan` }, client);
  });
  return { ok: true };
});
