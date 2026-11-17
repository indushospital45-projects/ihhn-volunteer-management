import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { programPatchSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";

const FIELDS = ["name", "description", "status", "start_date", "end_date", "coordinator_volunteer_id", "notes", "is_archived"] as const;

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can edit programs.");
  const d = await parseJson(req, programPatchSchema);
  const before = await queryOne<Record<string, unknown> & { start_date: string | null; end_date: string | null }>(`SELECT ${FIELDS.join(", ")} FROM programs WHERE id = $1`, [id]);
  if (!before) throw notFound("Program");
  const start = d.start_date !== undefined ? d.start_date : before.start_date;
  const end = d.end_date !== undefined ? d.end_date : before.end_date;
  if (start && end && end < start) throw new ApiError(422, "End date cannot be before start date.", { end_date: "Before start date" });
  const b = new SqlBuilder();
  const sets = FIELDS.filter((k) => d[k] !== undefined).map((k) => `${k} = ${b.p(d[k])}`);
  if (sets.length) await query(`UPDATE programs SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params);
  const action = d.is_archived === true ? "deactivate" : d.is_archived === false ? "reactivate" : "update";
  await audit(user, { action, entityType: "program", entityId: id, summary: `${action === "deactivate" ? "Archived" : action === "reactivate" ? "Restored" : "Updated"} program ${String(d.name ?? before.name)}`, changes: diff(before, d as Record<string, unknown>) });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can delete programs.");
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "programs", id, "program", [
      ["SELECT 1 FROM program_associations WHERE program_id = $1", ["chapter link", "chapter links"]],
      ["SELECT 1 FROM volunteer_programs WHERE program_id = $1", ["participating volunteer", "participating volunteers"]],
      ["SELECT 1 FROM tasks WHERE program_id = $1", ["related task", "related tasks"]],
    ], "Archive the program instead to keep its history.");
    const { rows } = await client.query<{ name: string }>("DELETE FROM programs WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "program", entityId: id, summary: `Deleted program ${rows[0].name}` }, client);
  });
  return { ok: true };
});
