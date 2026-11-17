import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { leadershipRolePatchSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";

const FIELDS = ["name", "level", "max_active_per_unit", "sort_order", "is_active"] as const;

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManageReference(user)) throw forbidden();
  const d = await parseJson(req, leadershipRolePatchSchema);
  const before = await queryOne<Record<string, unknown>>(`SELECT ${FIELDS.join(", ")} FROM leadership_roles WHERE id = $1`, [id]);
  if (!before) throw notFound("Role");
  const b = new SqlBuilder();
  const sets = FIELDS.filter((k) => d[k] !== undefined).map((k) => `${k} = ${b.p(d[k])}`);
  if (sets.length) await query(`UPDATE leadership_roles SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params);
  await audit(user, { action: "update", entityType: "leadership_role", entityId: id, summary: `Updated leadership role ${String(d.name ?? before.name)}`, changes: diff(before, d as Record<string, unknown>) });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageReference(user)) throw forbidden();
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "leadership_roles", id, "leadership role", [
      ["SELECT 1 FROM leadership_assignments WHERE role_id = $1", ["assignment (current or past)", "assignments (current or past)"]],
    ], "Retire the role instead; existing assignments and history are kept.");
    const { rows } = await client.query<{ name: string }>("DELETE FROM leadership_roles WHERE id = $1 RETURNING name", [id]);
    await audit(user, { action: "delete", entityType: "leadership_role", entityId: id, summary: `Deleted leadership role ${rows[0].name}` }, client);
  });
  return { ok: true };
});
