import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { programTeamBodySchema } from "@/lib/validation";
import { canWrite } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { planAccess } from "@/lib/data/program-plans";
import { syncAssignments } from "@/lib/data/program-assignments";

/**
 * Sets the program's "Team & work areas": { assignments: [{ work_area_id, volunteer_id, is_area_lead, notes }] }.
 * Administrators: anyone. Affiliation / Chapter Leads: only volunteers in their own Affiliation / Chapter, on
 * programs linked to their unit; assignments of other volunteers are left unchanged. Viewers: read-only.
 * Only the program's selected work areas can be used. Every change is written to the audit log.
 */
export const PUT = routeWithId(async ({ req, user, id }) => {
  if (!canWrite(user)) throw forbidden();
  const d = await parseJson(req, programTeamBodySchema);
  const program = await queryOne<{ name: string; is_archived: boolean }>("SELECT name, is_archived FROM programs WHERE id = $1", [id]);
  if (!program) throw notFound("Program");
  if (program.is_archived) throw new ApiError(409, "This program is archived. Restore it before changing its team.");
  const access = await planAccess(user, id);
  if (!access.tag) throw forbidden("You can assign volunteers only on programs linked to your affiliation or chapter.");
  const result = await transaction((client) => syncAssignments(client, user, { programId: id, programName: program.name, desired: d.assignments }));
  return { ok: true, ...result };
});
