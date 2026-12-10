import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { volunteerCategoryPatchSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";
import { getVolunteerCategory } from "@/lib/data/volunteer-categories";

const FORBIDDEN = "Only administrators can manage volunteer categories.";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManageReference(user)) throw forbidden(FORBIDDEN);
  const d = await parseJson(req, volunteerCategoryPatchSchema);
  const before = await getVolunteerCategory(id);
  if (!before) throw notFound("Volunteer category");

  if (d.move) {
    // Renumber the whole list in steps of 10, swapping this category with its neighbour.
    await transaction(async (client) => {
      const { rows } = await client.query<{ id: string }>("SELECT id FROM volunteer_categories ORDER BY sort_order, lower(name) FOR UPDATE");
      const ids = rows.map((r) => r.id);
      const i = ids.indexOf(id);
      const j = d.move === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      for (let k = 0; k < ids.length; k++) await client.query("UPDATE volunteer_categories SET sort_order = $2 WHERE id = $1", [ids[k], (k + 1) * 10]);
      await audit(user, { action: "update", entityType: "volunteer_category", entityId: id, summary: `Moved volunteer category ${before.name} ${d.move}` }, client);
    });
    return { ok: true };
  }

  if (d.name !== undefined && d.name.toLowerCase() !== before.name.toLowerCase()) {
    const clash = await queryOne("SELECT 1 FROM volunteer_categories WHERE lower(name) = lower($1) AND id <> $2", [d.name, id]);
    if (clash) throw new ApiError(409, `A category named "${d.name}" already exists.`, { name: "Already exists" });
  }
  const changes: Record<string, unknown> = {};
  for (const k of ["name", "description", "icon", "colour", "sort_order", "is_active"] as const) {
    if (d[k] !== undefined) changes[k] = d[k];
  }
  const keys = Object.keys(changes);
  if (keys.length) {
    await query(`UPDATE volunteer_categories SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...keys.map((k) => changes[k])]);
  }
  const action = d.is_active === false && before.is_active ? "deactivate" : d.is_active === true && !before.is_active ? "reactivate" : "update";
  const renamed = d.name !== undefined && d.name !== before.name;
  const summary =
    action === "deactivate"
      ? `Deactivated volunteer category ${before.name}`
      : action === "reactivate"
        ? `Reactivated volunteer category ${before.name}`
        : renamed
          ? `Renamed volunteer category ${before.name} to ${d.name}`
          : `Updated volunteer category ${before.name}`;
  await audit(user, { action, entityType: "volunteer_category", entityId: id, summary, changes: diff(before as unknown as Record<string, unknown>, changes) });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageReference(user)) throw forbidden(FORBIDDEN);
  const cat = await getVolunteerCategory(id);
  if (!cat) throw notFound("Volunteer category");
  await transaction(async (client) => {
    await lockAndCheckDependents(
      client,
      "volunteer_categories",
      id,
      "volunteer category",
      [["SELECT 1 FROM volunteer_category_links WHERE category_id = $1", ["volunteer", "volunteers"]]],
      "Deactivate it instead: it stays on those volunteers but cannot be newly chosen.",
    );
    const { rows } = await client.query<{ name: string }>("DELETE FROM volunteer_categories WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "volunteer_category", entityId: id, summary: `Deleted volunteer category ${rows[0].name}` }, client);
  });
  return { ok: true };
});
