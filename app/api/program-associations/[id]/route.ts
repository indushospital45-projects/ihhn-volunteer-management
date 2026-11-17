import { routeWithId, forbidden, notFound, badRequest, ApiError } from "@/lib/api";
import { programAssociationEditSchema, programAssociationPatchSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const raw: unknown = await req.json().catch(() => {
    throw badRequest("Request body must be valid JSON.");
  });
  const a = await queryOne<{ program_id: string; chapter_id: string; sub_chapter_id: string | null; program: string }>(
    "SELECT pa.program_id, pa.chapter_id, pa.sub_chapter_id, p.name AS program FROM program_associations pa JOIN programs p ON p.id = pa.program_id WHERE pa.id = $1",
    [id],
  );
  if (!a) throw notFound("Program link");
  if (!canManageUnit(user, a.chapter_id, a.sub_chapter_id)) throw forbidden();
  if ((raw as { action?: unknown } | null)?.action === "edit") {
    const e = programAssociationEditSchema.parse(raw);
    if (e.start_date && e.end_date && e.end_date < e.start_date) throw new ApiError(422, "End date cannot be before the start date.", { end_date: "Before start date" });
    await query("UPDATE program_associations SET start_date = $2, end_date = $3, notes = $4 WHERE id = $1", [id, e.start_date, e.end_date, e.notes]);
    await audit(user, { action: "update", entityType: "program", entityId: a.program_id, chapterId: a.chapter_id, subChapterId: a.sub_chapter_id, summary: `Updated program link: ${a.program}` });
    return { ok: true };
  }
  const d = programAssociationPatchSchema.parse(raw);
  await query(
    "UPDATE program_associations SET is_active = $2, end_date = CASE WHEN $2 THEN NULL ELSE COALESCE($3::date, current_date) END WHERE id = $1",
    [id, d.is_active, d.end_date],
  );
  await audit(user, {
    action: d.is_active ? "reactivate" : "end",
    entityType: "program",
    entityId: a.program_id,
    chapterId: a.chapter_id,
    subChapterId: a.sub_chapter_id,
    summary: `${d.is_active ? "Re-activated" : "Ended"} program link: ${a.program}`,
  });
  return { ok: true };
});

// Removes a link entered by mistake. To record that a unit stopped supporting a program, end the link instead.
export const DELETE = routeWithId(async ({ user, id }) => {
  const a = await queryOne<{ program_id: string; chapter_id: string; sub_chapter_id: string | null; program: string }>(
    "SELECT pa.program_id, pa.chapter_id, pa.sub_chapter_id, p.name AS program FROM program_associations pa JOIN programs p ON p.id = pa.program_id WHERE pa.id = $1",
    [id],
  );
  if (!a) throw notFound("Program link");
  if (!canManageUnit(user, a.chapter_id, a.sub_chapter_id)) throw forbidden();
  await transaction(async (client) => {
    await client.query("DELETE FROM program_associations WHERE id = $1", [id]);
    await audit(user, { action: "delete", entityType: "program", entityId: a.program_id, chapterId: a.chapter_id, subChapterId: a.sub_chapter_id, summary: `Deleted program link: ${a.program}` }, client);
  });
  return { ok: true };
});
