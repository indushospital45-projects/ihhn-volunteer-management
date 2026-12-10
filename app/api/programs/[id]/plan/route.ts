import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { programPlanSchema } from "@/lib/validation";
import { canManagePlans } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit } from "@/lib/audit";
import { getPlan, movePlanStart } from "@/lib/data/program-plans";
import { monthLabel, monthOf, planTitle } from "@/lib/constants";

/**
 * Creates the program's plan (one month per month of the program's duration), or changes its start month / notes.
 * When the program has a start date, the plan always starts in that month.
 */
export const PUT = routeWithId(async ({ req, user, id }) => {
  if (!canManagePlans(user)) throw forbidden("Only administrators can set up or change a program's plan.");
  const d = await parseJson(req, programPlanSchema);
  const program = await queryOne<{ name: string; is_archived: boolean; start_date: string | null; duration_months: number }>(
    "SELECT name, is_archived, start_date, duration_months FROM programs WHERE id = $1",
    [id],
  );
  if (!program) throw notFound("Program");
  // the plan follows the program's start date; the chosen month is used only while the program has none
  if (program.start_date) d.start_month = monthOf(program.start_date);
  const title = planTitle(program.duration_months);
  if (program.is_archived) throw new ApiError(409, "This program is archived. Restore it before changing its plan.");
  const before = await getPlan(id);
  await transaction(async (client) => {
    if (!before) {
      await client.query("INSERT INTO program_plans(program_id, start_month, notes, created_by) VALUES ($1,$2,$3,$4)", [id, d.start_month, d.notes, user.id]);
      await audit(user, { action: "create", entityType: "program_plan", entityId: id, summary: `Created the ${title} of ${program.name} starting ${monthLabel(d.start_month)}` }, client);
      return;
    }
    // Keeps every activity in its plan month: due dates move by the same number of months.
    const moved = await movePlanStart(client, user, id, d.start_month);
    await client.query("UPDATE program_plans SET notes = $2 WHERE program_id = $1", [id, d.notes]);
    await audit(
      user,
      {
        action: "update",
        entityType: "program_plan",
        entityId: id,
        summary: `Updated the ${title} of ${program.name}${moved ? `: ${moved.summary}` : ""}`,
        changes: moved ? { start_month: { from: moved.from, to: moved.to } } : null,
      },
      client,
    );
  });
  return { ok: true };
});

/** Deletes an empty plan. Plans with activities must have their activities deleted first. */
export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManagePlans(user)) throw forbidden("Only administrators can delete a program's plan.");
  const program = await queryOne<{ name: string }>("SELECT name FROM programs WHERE id = $1", [id]);
  if (!program) throw notFound("Program");
  await transaction(async (client) => {
    const locked = await client.query("SELECT 1 FROM program_plans WHERE program_id = $1 FOR UPDATE", [id]);
    if (!locked.rowCount) throw notFound("Program plan");
    await lockAndCheckDependents(client, "programs", id, "program plan", [
      ["SELECT 1 FROM program_plan_activities WHERE program_id = $1", ["activity", "activities"]],
    ], "Delete its activities first.");
    await client.query("DELETE FROM program_plans WHERE program_id = $1", [id]);
    await audit(user, { action: "delete", entityType: "program_plan", entityId: id, summary: `Deleted the plan of ${program.name}` }, client);
  });
  return { ok: true };
});
