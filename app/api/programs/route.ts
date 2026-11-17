import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { programSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can create programs.");
  const d = await parseJson(req, programSchema);
  if (d.start_date && d.end_date && d.end_date < d.start_date) throw new ApiError(422, "End date cannot be before start date.", { end_date: "Before start date" });
  const row = await queryOne<{ id: string }>(
    `INSERT INTO programs(name, description, status, start_date, end_date, coordinator_volunteer_id, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [d.name, d.description, d.status, d.start_date, d.end_date, d.coordinator_volunteer_id, d.notes, user.id],
  );
  await audit(user, { action: "create", entityType: "program", entityId: row!.id, summary: `Created program ${d.name}` });
  return { id: row!.id };
});
