import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { supportAreaPatchSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";
import { getSupportArea } from "@/lib/data/support-areas";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can manage support areas.");
  const d = await parseJson(req, supportAreaPatchSchema);
  const before = await getSupportArea(id);
  if (!before) throw notFound("Support area");

  if (d.move) {
    // Renumber the whole list in steps of 10, swapping this option with its neighbour.
    await transaction(async (client) => {
      const { rows } = await client.query<{ id: string }>("SELECT id FROM support_areas ORDER BY sort_order, lower(name) FOR UPDATE");
      const ids = rows.map((r) => r.id);
      const i = ids.indexOf(id);
      const j = d.move === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      for (let k = 0; k < ids.length; k++) await client.query("UPDATE support_areas SET sort_order = $2 WHERE id = $1", [ids[k], (k + 1) * 10]);
      await audit(user, { action: "update", entityType: "support_area", entityId: id, summary: `Moved support area ${before.name} ${d.move}` }, client);
    });
    return { ok: true };
  }

  // "Other" (the option that asks for a description) can be renamed but must stay available.
  if (before.is_other && d.is_active === false) {
    throw new ApiError(409, `"${before.name}" is the option for answers not in the list and cannot be deactivated. You can rename it.`);
  }
  const changes: Record<string, unknown> = {};
  if (d.name !== undefined) changes.name = d.name;
  if (d.sort_order !== undefined) changes.sort_order = d.sort_order;
  if (d.is_active !== undefined) changes.is_active = d.is_active;
  const keys = Object.keys(changes);
  if (keys.length) {
    await query(`UPDATE support_areas SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...keys.map((k) => changes[k])]);
  }
  const action = d.is_active === false ? "deactivate" : d.is_active === true ? "reactivate" : "update";
  const renamed = d.name !== undefined && d.name !== before.name;
  const summary =
    action === "deactivate"
      ? `Deactivated support area ${before.name}`
      : action === "reactivate"
        ? `Reactivated support area ${before.name}`
        : renamed
          ? `Renamed support area ${before.name} to ${d.name}`
          : `Updated support area ${before.name}`;
  await audit(user, { action, entityType: "support_area", entityId: id, summary, changes: diff(before as unknown as Record<string, unknown>, changes) });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can manage support areas.");
  const area = await getSupportArea(id);
  if (!area) throw notFound("Support area");
  if (area.is_other) throw new ApiError(409, `"${area.name}" is the option for answers not in the list and cannot be deleted.`);
  await transaction(async (client) => {
    await lockAndCheckDependents(
      client,
      "support_areas",
      id,
      "support area",
      [["SELECT 1 FROM volunteer_support_area_links WHERE support_area_id = $1", ["volunteer", "volunteers"]]],
      "Deactivate it instead: it stays on those volunteers but cannot be newly selected.",
    );
    const { rows } = await client.query<{ name: string }>("DELETE FROM support_areas WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "support_area", entityId: id, summary: `Deleted support area ${rows[0].name}` }, client);
  });
  return { ok: true };
});
