import "server-only";
import { query, queryOne, SqlBuilder } from "../db";
import { readsEverything, scopeSql, type SessionUser } from "../permissions";

export interface ProgramRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  start_date: string | null;
  end_date: string | null;
  coordinator_volunteer_id: string | null;
  coordinator_name: string | null;
  notes: string | null;
  is_archived: boolean;
  units: number;
  volunteers: number;
  open_tasks: number;
  created_at: string;
  updated_at: string;
}

/** Programs are organisation-wide; counts are limited to the user's scope. */
export async function listPrograms(
  user: SessionUser,
  opts: { includeArchived?: boolean; q?: string | null; status?: string | null; id?: string } = {},
): Promise<ProgramRow[]> {
  const b = new SqlBuilder();
  const pa = scopeSql(user, "pa.chapter_id", "pa.sub_chapter_id", b.p.bind(b));
  const vol = scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b));
  const tsk = scopeSql(user, "t.chapter_id", "t.sub_chapter_id", b.p.bind(b));
  if (opts.id) b.where(`p.id = ${b.p(opts.id)}`);
  if (!opts.includeArchived) b.where("NOT p.is_archived");
  if (opts.status) b.where(`p.status = ${b.p(opts.status)}`);
  if (opts.q) b.where(`p.name ILIKE ${b.p(`%${opts.q}%`)}`);
  return query<ProgramRow>(
    `SELECT p.id, p.name, p.description, p.status, p.start_date, p.end_date, p.coordinator_volunteer_id,
            cv.full_name AS coordinator_name, p.notes, p.is_archived, p.created_at, p.updated_at,
       (SELECT count(*) FROM program_associations pa WHERE pa.program_id = p.id AND pa.is_active AND ${pa}) AS units,
       (SELECT count(*) FROM volunteer_programs vp JOIN volunteers v ON v.id = vp.volunteer_id
          WHERE vp.program_id = p.id AND v.status = 'active' AND ${vol}) AS volunteers,
       (SELECT count(*) FROM tasks t WHERE t.program_id = p.id AND t.status IN ('todo','in_progress','blocked') AND ${tsk}) AS open_tasks
     FROM programs p LEFT JOIN volunteers cv ON cv.id = p.coordinator_volunteer_id
     ${b.whereSql()}
     ORDER BY p.is_archived, p.name`,
    b.params,
  );
}

export async function getProgram(user: SessionUser, id: string) {
  const rows = await listPrograms(user, { id, includeArchived: true });
  const p = rows[0] ?? null;
  // Coordinator name only shown if the coordinator is within the user's scope.
  if (p && p.coordinator_volunteer_id && !readsEverything(user)) {
    const b = new SqlBuilder();
    b.where(`v.id = ${b.p(p.coordinator_volunteer_id)}`);
    b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
    const ok = await queryOne(`SELECT 1 FROM volunteers v ${b.whereSql()}`, b.params);
    if (!ok) p.coordinator_name = "(outside your chapters)";
  }
  return p;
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
            (SELECT count(*) FROM volunteer_programs vp JOIN volunteers v ON v.id = vp.volunteer_id
              WHERE vp.program_id = pa.program_id AND v.status = 'active' AND v.chapter_id = pa.chapter_id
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
