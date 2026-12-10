import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { volunteerCategorySchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { listVolunteerCategories } from "@/lib/data/volunteer-categories";

export const GET = route(async () => ({ items: await listVolunteerCategories(true) }));

/** Settings → Volunteer categories: add a category (administrators). */
export const POST = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can manage volunteer categories.");
  const d = await parseJson(req, volunteerCategorySchema);
  const clash = await queryOne("SELECT 1 FROM volunteer_categories WHERE lower(name) = lower($1)", [d.name]);
  if (clash) throw new ApiError(409, `A category named "${d.name}" already exists.`, { name: "Already exists" });
  const row = await queryOne<{ id: string }>(
    "INSERT INTO volunteer_categories (name, description, icon, colour, sort_order) VALUES ($1,$2,$3,$4,$5) RETURNING id",
    [d.name, d.description, d.icon, d.colour, d.sort_order],
  );
  await audit(user, { action: "create", entityType: "volunteer_category", entityId: row!.id, summary: `Created volunteer category ${d.name}` });
  return { id: row!.id };
});
