import { route, parseJson, forbidden } from "@/lib/api";
import { workAreaSchema } from "@/lib/validation";
import { canManagePlans } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { listWorkAreas } from "@/lib/data/work-areas";

export const GET = route(async () => ({ items: await listWorkAreas(true) }));

export const POST = route(async ({ req, user }) => {
  if (!canManagePlans(user)) throw forbidden("Only administrators can manage work areas.");
  const d = await parseJson(req, workAreaSchema);
  const row = await queryOne<{ id: string }>("INSERT INTO work_areas(name, sort_order) VALUES ($1,$2) RETURNING id", [d.name, d.sort_order]);
  await audit(user, { action: "create", entityType: "work_area", entityId: row!.id, summary: `Created work area ${d.name}` });
  return { id: row!.id };
});
