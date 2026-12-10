import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { workAreaPatchSchema } from "@/lib/validation";
import { canManagePlans } from "@/lib/permissions";
import { query, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";
import { getWorkArea } from "@/lib/data/work-areas";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManagePlans(user)) throw forbidden("Only administrators can manage work areas.");
  const d = await parseJson(req, workAreaPatchSchema);
  const before = await getWorkArea(id);
  if (!before) throw notFound("Work area");

  if (d.move) {
    // Renumber the whole list in steps of 10, swapping this area with its neighbour.
    await transaction(async (client) => {
      const { rows } = await client.query<{ id: string }>("SELECT id FROM work_areas ORDER BY sort_order, lower(name) FOR UPDATE");
      const ids = rows.map((r) => r.id);
      const i = ids.indexOf(id);
      const j = d.move === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      for (let k = 0; k < ids.length; k++) await client.query("UPDATE work_areas SET sort_order = $2 WHERE id = $1", [ids[k], (k + 1) * 10]);
      await audit(user, { action: "update", entityType: "work_area", entityId: id, summary: `Moved work area ${before.name} ${d.move}` }, client);
    });
    return { ok: true };
  }

  const changes: Record<string, unknown> = {};
  if (d.name !== undefined) changes.name = d.name;
  if (d.sort_order !== undefined) changes.sort_order = d.sort_order;
  if (d.is_active !== undefined) changes.is_active = d.is_active;
  const keys = Object.keys(changes);
  if (keys.length) {
    await query(`UPDATE work_areas SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...keys.map((k) => changes[k])]);
  }
  const action = d.is_active === false ? "deactivate" : d.is_active === true ? "reactivate" : "update";
  const renamed = d.name !== undefined && d.name !== before.name;
  const summary =
    action === "deactivate"
      ? `Deactivated work area ${before.name}`
      : action === "reactivate"
        ? `Reactivated work area ${before.name}`
        : renamed
          ? `Renamed work area ${before.name} to ${d.name}`
          : `Updated work area ${before.name}`;
  await audit(user, { action, entityType: "work_area", entityId: id, summary, changes: diff(before as unknown as Record<string, unknown>, changes) });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManagePlans(user)) throw forbidden("Only administrators can manage work areas.");
  await transaction(async (client) => {
    await lockAndCheckDependents(
      client,
      "work_areas",
      id,
      "work area",
      [
        ["SELECT 1 FROM program_work_areas WHERE work_area_id = $1", ["program", "programs"]],
        ["SELECT 1 FROM program_plan_activities WHERE work_area_id = $1", ["plan activity", "plan activities"]],
        ["SELECT 1 FROM program_plan_assignees WHERE work_area_id = $1", ["tagged person", "tagged people"]],
        ["SELECT 1 FROM program_assignments WHERE work_area_id = $1", ["assigned volunteer", "assigned volunteers"]],
      ],
      "Deactivate it instead: it stays on existing programs but cannot be newly selected.",
    );
    const { rows } = await client.query<{ name: string }>("DELETE FROM work_areas WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "work_area", entityId: id, summary: `Deleted work area ${rows[0].name}` }, client);
  });
  return { ok: true };
});
