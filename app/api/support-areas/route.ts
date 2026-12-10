import { route, parseJson, forbidden } from "@/lib/api";
import { supportAreaSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { listSupportAreas } from "@/lib/data/support-areas";

export const GET = route(async () => ({ items: await listSupportAreas(true) }));

/** Settings → Support areas: add an option to "Which area would you like to support?" (administrators). */
export const POST = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can manage support areas.");
  const d = await parseJson(req, supportAreaSchema);
  const row = await queryOne<{ id: string }>("INSERT INTO support_areas(name, sort_order) VALUES ($1,$2) RETURNING id", [d.name, d.sort_order]);
  await audit(user, { action: "create", entityType: "support_area", entityId: row!.id, summary: `Created support area ${d.name}` });
  return { id: row!.id };
});
