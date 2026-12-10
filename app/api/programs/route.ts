import { route, parseJson, forbidden } from "@/lib/api";
import { programSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { setProgramWorkAreas } from "@/lib/data/work-areas";
import { syncAssignments } from "@/lib/data/program-assignments";
import { durationLabel, programEndDate } from "@/lib/constants";

export const POST = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can create programs.");
  const d = await parseJson(req, programSchema);
  // the end date is never taken from the client: start date + duration − 1 day (empty without a start date)
  const endDate = d.start_date ? programEndDate(d.start_date, d.duration_months) : null;
  const id = await transaction(async (client) => {
    const row = await queryOne<{ id: string }>(
      `INSERT INTO programs(name, status, start_date, duration_months, end_date, admin_notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [d.name, d.status, d.start_date, d.duration_months, endDate, d.admin_notes, user.id],
      client,
    );
    const areas = await setProgramWorkAreas(client, row!.id, d.work_area_ids);
    await audit(user, { action: "create", entityType: "program", entityId: row!.id, summary: `Created program ${d.name} (${durationLabel(d.duration_months)})${areas ? ` (work areas: ${areas.replace(/^added /, "")})` : ""}` }, client);
    // "Team & work areas": one audit entry per assignment
    await syncAssignments(client, user, { programId: row!.id, programName: d.name, desired: d.assignments });
    return row!.id;
  });
  return { id };
});
