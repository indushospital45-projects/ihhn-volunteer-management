import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { programAssociationSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";
import { resolveUnit } from "@/lib/data/units";

// Link a program to a chapter or sub-chapter. Re-linking a previously ended link reactivates it.
export const POST = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, programAssociationSchema);
  const program = await queryOne<{ name: string; is_archived: boolean }>("SELECT name, is_archived FROM programs WHERE id = $1", [id]);
  if (!program) throw notFound("Program");
  if (program.is_archived) throw new ApiError(409, "This program is archived.");
  if (!(await resolveUnit(d.chapter_id, d.sub_chapter_id))) throw new ApiError(422, "The sub-chapter does not belong to the selected main chapter.", { sub_chapter_id: "Not part of this chapter" });
  if (!canManageUnit(user, d.chapter_id, d.sub_chapter_id)) throw forbidden("You can only link programs to your own chapter or sub-chapter.");
  const row = await queryOne<{ id: string }>(
    `INSERT INTO program_associations(program_id, chapter_id, sub_chapter_id, start_date, notes, created_by)
     VALUES ($1,$2,$3,COALESCE($4::date, current_date),$5,$6)
     ON CONFLICT (program_id, chapter_id, COALESCE(sub_chapter_id, '00000000-0000-0000-0000-000000000000'::uuid))
     DO UPDATE SET is_active = true, end_date = NULL, start_date = COALESCE($4::date, program_associations.start_date), notes = COALESCE($5, program_associations.notes)
     RETURNING id`,
    [id, d.chapter_id, d.sub_chapter_id, d.start_date, d.notes, user.id],
  );
  const unit = await queryOne<{ label: string }>(
    "SELECT c.name || COALESCE(' / ' || s.name, '') AS label FROM chapters c LEFT JOIN sub_chapters s ON s.id = $2 WHERE c.id = $1",
    [d.chapter_id, d.sub_chapter_id],
  );
  await audit(user, { action: "assign", entityType: "program", entityId: id, chapterId: d.chapter_id, subChapterId: d.sub_chapter_id, summary: `Linked program ${program.name} to ${unit?.label}` });
  return { id: row!.id };
});
