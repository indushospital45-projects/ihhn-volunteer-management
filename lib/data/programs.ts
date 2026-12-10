import "server-only";
import { query, SqlBuilder } from "../db";
import { canViewAdminNotes, scopeSql, type SessionUser } from "../permissions";

export interface ProgramRow {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  /** 3, 6 or 12 */
  duration_months: number;
  /** internal; always null for users who may not see admin notes (viewers) */
  admin_notes: string | null;
  is_archived: boolean;
  units: number;
  /** distinct active volunteers assigned to the program (in the user's scope) */
  volunteers: number;
  /** selected work areas with at least one active volunteer, out of all selected work areas */
  staffed_areas: number;
  total_areas: number;
  open_tasks: number;
  created_at: string;
  updated_at: string;
}

/** Programs are organisation-wide; counts are limited to the user's scope. */
export async function listPrograms(
  user: SessionUser,
  opts: { includeArchived?: boolean; q?: string | null; status?: string | null; id?: string; workAreaId?: string | null; duration?: number | null } = {},
): Promise<ProgramRow[]> {
  const b = new SqlBuilder();
  const pa = scopeSql(user, "pa.chapter_id", "pa.sub_chapter_id", b.p.bind(b));
  const vol = scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b));
  const tsk = scopeSql(user, "t.chapter_id", "t.sub_chapter_id", b.p.bind(b));
  if (opts.id) b.where(`p.id = ${b.p(opts.id)}`);
  if (!opts.includeArchived) b.where("NOT p.is_archived");
  if (opts.status) b.where(`p.status = ${b.p(opts.status)}`);
  if (opts.duration) b.where(`p.duration_months = ${b.p(opts.duration)}`);
  const notes = canViewAdminNotes(user);
  if (opts.q) {
    // program name, admin notes (only for users who may see them) and assigned volunteers inside the user's scope
    const like = b.p(`%${opts.q}%`);
    const tagged = scopeSql(user, "qv.chapter_id", "qv.sub_chapter_id", b.p.bind(b));
    b.where(`(p.name ILIKE ${like}${notes ? ` OR p.admin_notes ILIKE ${like}` : ""}
             OR EXISTS (SELECT 1 FROM program_assignments qp JOIN volunteers qv ON qv.id = qp.volunteer_id
                         WHERE qp.program_id = p.id AND qv.full_name ILIKE ${like} AND ${tagged}))`);
  }
  if (opts.workAreaId) b.where(`EXISTS (SELECT 1 FROM program_work_areas pw WHERE pw.program_id = p.id AND pw.work_area_id = ${b.p(opts.workAreaId)})`);
  return query<ProgramRow>(
    `SELECT p.id, p.name, p.status, p.start_date, p.end_date, p.duration_months,
            ${notes ? "p.admin_notes" : "NULL::text AS admin_notes"}, p.is_archived, p.created_at, p.updated_at,
       (SELECT count(*) FROM program_associations pa WHERE pa.program_id = p.id AND pa.is_active AND ${pa}) AS units,
       (SELECT count(DISTINCT pp.volunteer_id) FROM program_assignments pp JOIN volunteers v ON v.id = pp.volunteer_id
          WHERE pp.program_id = p.id AND v.status = 'active' AND ${vol})::int AS volunteers,
       (SELECT count(*) FROM program_work_areas pw WHERE pw.program_id = p.id
          AND EXISTS (SELECT 1 FROM program_assignments sa JOIN volunteers sv ON sv.id = sa.volunteer_id
                       WHERE sa.program_id = p.id AND sa.work_area_id = pw.work_area_id AND sv.status = 'active'))::int AS staffed_areas,
       (SELECT count(*) FROM program_work_areas pw WHERE pw.program_id = p.id)::int AS total_areas,
       (SELECT count(*) FROM tasks t WHERE t.program_id = p.id AND t.status IN ('todo','in_progress','blocked') AND ${tsk}) AS open_tasks
     FROM programs p
     ${b.whereSql()}
     ORDER BY p.is_archived, p.name`,
    b.params,
  );
}

export async function getProgram(user: SessionUser, id: string) {
  const rows = await listPrograms(user, { id, includeArchived: true });
  return rows[0] ?? null;
}

export interface AssociationRow {
  id: string;
  program_id: string;
  program_name: string;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  notes: string | null;
  volunteers: number;
}

export async function listAssociations(
  user: SessionUser,
  f: { programId?: string; chapterId?: string; subChapterId?: string; activeOnly?: boolean } = {},
): Promise<AssociationRow[]> {
  const b = new SqlBuilder();
  b.where(scopeSql(user, "pa.chapter_id", "pa.sub_chapter_id", b.p.bind(b)));
  if (f.programId) b.where(`pa.program_id = ${b.p(f.programId)}`);
  if (f.chapterId) b.where(`pa.chapter_id = ${b.p(f.chapterId)}`);
  if (f.subChapterId) b.where(`pa.sub_chapter_id = ${b.p(f.subChapterId)}`);
  if (f.activeOnly) b.where("pa.is_active");
  return query<AssociationRow>(
    `SELECT pa.id, pa.program_id, p.name AS program_name, pa.chapter_id, c.name AS chapter_name,
            pa.sub_chapter_id, s.name AS sub_chapter_name,
            pa.start_date, pa.end_date, pa.is_active, pa.notes,
            (SELECT count(DISTINCT pp.volunteer_id) FROM program_assignments pp JOIN volunteers v ON v.id = pp.volunteer_id
              WHERE pp.program_id = pa.program_id AND v.status = 'active' AND v.chapter_id = pa.chapter_id
                AND (pa.sub_chapter_id IS NULL OR v.sub_chapter_id = pa.sub_chapter_id)) AS volunteers
       FROM program_associations pa
       JOIN programs p ON p.id = pa.program_id
       JOIN chapters c ON c.id = pa.chapter_id
       LEFT JOIN sub_chapters s ON s.id = pa.sub_chapter_id
       ${b.whereSql()}
      ORDER BY pa.is_active DESC, p.name, c.sort_order, c.name, s.name NULLS FIRST`,
    b.params,
  );
}

export async function programOptions(): Promise<{ id: string; name: string }[]> {
  return query("SELECT id, name FROM programs WHERE NOT is_archived ORDER BY name");
}
