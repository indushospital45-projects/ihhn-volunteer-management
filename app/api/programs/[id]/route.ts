import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { programPatchSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";
import { setProgramWorkAreas } from "@/lib/data/work-areas";
import { syncAssignments } from "@/lib/data/program-assignments";
import { activitiesBeyond, movePlanStart } from "@/lib/data/program-plans";
import { durationLabel, monthLabel, monthOf, programEndDate } from "@/lib/constants";

const FIELDS = ["name", "status", "start_date", "duration_months", "end_date", "admin_notes", "is_archived"] as const;
type Before = Record<string, unknown> & { name: string; start_date: string | null; end_date: string | null; duration_months: number };

/** "Kick-off" (month 5 – May 2027), "…" … for error messages */
function describeActivities(rows: { title: string; month_no: number; month_start: string }[]): string {
  const shown = rows.slice(0, 8).map((a) => `"${a.title}" (month ${a.month_no} – ${monthLabel(a.month_start)})`);
  return `${shown.join(", ")}${rows.length > shown.length ? ` and ${rows.length - shown.length} more` : ""}`;
}

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can edit programs.");
  const d = await parseJson(req, programPatchSchema);
  if (!(await queryOne("SELECT 1 FROM programs WHERE id = $1", [id]))) throw notFound("Program");
  await transaction(async (client) => {
    const before = (await queryOne<Before>(`SELECT ${FIELDS.join(", ")} FROM programs WHERE id = $1 FOR UPDATE`, [id], client))!;
    const start = d.start_date !== undefined ? d.start_date : before.start_date;
    const duration = d.duration_months ?? before.duration_months;
    // the end date is never taken from the client: start date + duration − 1 day (empty without a start date)
    const values: Record<string, unknown> = { ...d };
    delete values.end_date;
    if (d.start_date !== undefined || d.duration_months !== undefined) values.end_date = start ? programEndDate(start, duration) : null;

    // Shortening the duration: plan activities in later months must be moved or removed first – or removed
    // here when the user explicitly confirmed it. Never deleted silently.
    const removed: string[] = [];
    if (duration < before.duration_months) {
      const beyond = await activitiesBeyond(id, duration, client);
      if (beyond.length && !d.remove_out_of_range_activities) {
        throw new ApiError(
          409,
          `The plan has ${beyond.length} activit${beyond.length === 1 ? "y" : "ies"} after month ${duration}: ${describeActivities(beyond)}. ` +
            `Move ${beyond.length === 1 ? "it" : "them"} to months 1–${duration} or remove ${beyond.length === 1 ? "it" : "them"} first, or confirm removing ${beyond.length === 1 ? "it" : "them"}.`,
          { duration_months: `${beyond.length} plan activit${beyond.length === 1 ? "y is" : "ies are"} in later months` },
        );
      }
      for (const a of beyond) {
        await query("DELETE FROM program_plan_activities WHERE id = $1", [a.id], client);
        await audit(
          user,
          {
            action: "delete",
            entityType: "program_plan",
            entityId: id,
            summary: `Deleted activity "${a.title}" (month ${a.month_no}) from the ${before.name} plan: the program was shortened to ${durationLabel(duration)}`,
          },
          client,
        );
        removed.push(a.title);
      }
    }

    const b = new SqlBuilder();
    const sets = FIELDS.filter((k) => values[k] !== undefined).map((k) => `${k} = ${b.p(values[k])}`);
    if (sets.length) await query(`UPDATE programs SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params, client);
    // the plan always starts in the program's start month
    const moved = start && d.start_date !== undefined ? await movePlanStart(client, user, id, monthOf(start)) : null;
    const action = d.is_archived === true ? "deactivate" : d.is_archived === false ? "reactivate" : "update";
    const name = String(d.name ?? before.name);
    // "Team & work areas" is saved between adding new work areas and removing unticked ones (one audit entry per
    // assignment added, changed or removed)
    let team: string | null = null;
    const saveTeam = async () => {
      if (d.assignments !== undefined) team = (await syncAssignments(client, user, { programId: id, programName: name, desired: d.assignments })).summary;
    };
    let areas: string | null = null;
    if (d.work_area_ids !== undefined) areas = await setProgramWorkAreas(client, id, d.work_area_ids, saveTeam);
    else await saveTeam();
    const { work_area_ids: _ignored, assignments: _team, remove_out_of_range_activities: _confirm, ...fields } = values as typeof d & { end_date?: string | null };
    const changes: Record<string, unknown> = diff(before, fields as Record<string, unknown>);
    if (moved) changes.plan_start_month = { from: moved.from, to: moved.to };
    if (removed.length) changes.plan_activities_removed = removed.join(", ");
    // the history tab is visible to viewers: never copy the internal notes into the audit log
    if (changes.admin_notes) changes.admin_notes = { from: "(hidden)", to: "(changed)" };
    if (areas) changes.work_areas = areas;
    if (team) changes.team = team;
    await audit(
      user,
      {
        action,
        entityType: "program",
        entityId: id,
        summary: `${action === "deactivate" ? "Archived" : action === "reactivate" ? "Restored" : "Updated"} program ${name}${areas ? ` (work areas: ${areas})` : ""}`,
        changes,
      },
      client,
    );
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can delete programs.");
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "programs", id, "program", [
      ["SELECT 1 FROM program_associations WHERE program_id = $1", ["affiliation / chapter link", "affiliation / chapter links"]],
      ["SELECT 1 FROM volunteer_programs WHERE program_id = $1", ["participating volunteer", "participating volunteers"]],
      ["SELECT 1 FROM tasks WHERE program_id = $1", ["related task", "related tasks"]],
      ["SELECT 1 FROM program_plan_activities WHERE program_id = $1", ["program plan activity", "program plan activities"]],
      ["SELECT 1 FROM program_plan_assignees WHERE program_id = $1 AND activity_id IS NULL", ["tagged team member", "tagged team members"]],
      ["SELECT 1 FROM program_assignments WHERE program_id = $1", ["assigned volunteer", "assigned volunteers"]],
    ], "Archive the program instead to keep its history.");
    const { rows } = await client.query<{ name: string }>("DELETE FROM programs WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "program", entityId: id, summary: `Deleted program ${rows[0].name}` }, client);
  });
  return { ok: true };
});
