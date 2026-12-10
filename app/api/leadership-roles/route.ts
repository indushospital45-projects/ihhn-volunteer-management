import { route, parseJson, forbidden } from "@/lib/api";
import { leadershipRoleSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden();
  const d = await parseJson(req, leadershipRoleSchema);
  const row = await queryOne<{ id: string }>(
    "INSERT INTO leadership_roles(name, level, max_active_per_unit, sort_order) VALUES ($1,$2,$3,$4) RETURNING id",
    [d.name, d.level, d.max_active_per_unit, d.sort_order],
  );
  await audit(user, { action: "create", entityType: "leadership_role", entityId: row!.id, summary: `Created management role ${d.name}` });
  return { id: row!.id };
});
