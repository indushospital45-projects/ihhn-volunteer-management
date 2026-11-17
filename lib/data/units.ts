import "server-only";
import { query, queryOne, SqlBuilder } from "../db";
import {
  chapterScopeSql,
  isGlobal,
  scopeSql,
  subChapterScopeSql,
  type SessionUser,
} from "../permissions";

export interface ChapterRow {
  id: string;
  name: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  established_year: number | null;
  is_active: boolean;
  sub_chapters: number;
  volunteers: number;
  open_tasks: number;
  leads: string | null;
}

const LEADS_SQL = (unit: "chapter" | "sub") => `
  (SELECT string_agg(v.full_name || ' (' || r.name || ')', ', ' ORDER BY r.sort_order, v.full_name)
     FROM leadership_assignments la
     JOIN volunteers v ON v.id = la.volunteer_id
     JOIN leadership_roles r ON r.id = la.role_id
    WHERE la.status = 'active' AND ${unit === "chapter" ? "la.chapter_id = c.id AND la.sub_chapter_id IS NULL" : "la.sub_chapter_id = s.id"})`;

export async function listChapters(
  user: SessionUser,
  opts: { q?: string | null; includeInactive?: boolean } = {},
): Promise<ChapterRow[]> {
  const b = new SqlBuilder();
  b.where(chapterScopeSql(user, "c.id", b.p.bind(b)));
  const sub = subChapterScopeSql(user, "s.id", "s.chapter_id", b.p.bind(b));
  const vol = scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b));
  const tsk = scopeSql(user, "t.chapter_id", "t.sub_chapter_id", b.p.bind(b));
  if (!opts.includeInactive) b.where("c.is_active");
  if (opts.q) {
    const like = b.p(`%${opts.q}%`);
    b.where(`(c.name ILIKE ${like} OR EXISTS (
      SELECT 1 FROM sub_chapters s WHERE s.chapter_id = c.id AND (s.name ILIKE ${like} OR s.city ILIKE ${like})))`);
  }
  return query<ChapterRow>(
    `SELECT c.id, c.name, c.description, c.email, c.phone, c.website,
            c.established_year, c.is_active,
       (SELECT count(*) FROM sub_chapters s WHERE s.chapter_id = c.id AND s.is_active AND ${sub}) AS sub_chapters,
       (SELECT count(*) FROM volunteers v WHERE v.chapter_id = c.id AND v.status = 'active' AND ${vol}) AS volunteers,
       (SELECT count(*) FROM tasks t WHERE t.chapter_id = c.id AND t.status IN ('todo','in_progress','blocked') AND ${tsk}) AS open_tasks,
       ${LEADS_SQL("chapter")} AS leads
     FROM chapters c
     ${b.whereSql()}
     ORDER BY c.sort_order, c.name`,
    b.params,
  );
}

export async function getChapter(user: SessionUser, id: string): Promise<ChapterRow | null> {
  const rows = await listChapters(user, { includeInactive: true });
  return rows.find((r) => r.id === id) ?? null;
}

export interface SubChapterRow {
  id: string;
  name: string;
  city: string | null;
  chapter_id: string;
  chapter_name: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  established_year: number | null;
  is_active: boolean;
  volunteers: number;
  open_tasks: number;
  leads: string | null;
}

export async function listSubChapters(
  user: SessionUser,
  opts: { chapterId?: string | null; includeInactive?: boolean; id?: string } = {},
): Promise<SubChapterRow[]> {
  const b = new SqlBuilder();
  b.where(subChapterScopeSql(user, "s.id", "s.chapter_id", b.p.bind(b)));
  if (opts.id) b.where(`s.id = ${b.p(opts.id)}`);
  if (opts.chapterId) b.where(`s.chapter_id = ${b.p(opts.chapterId)}`);
  if (!opts.includeInactive) b.where("s.is_active");
  return query<SubChapterRow>(
    `SELECT s.id, s.name, s.city, s.chapter_id, c.name AS chapter_name,
            s.description, s.email, s.phone, s.established_year, s.is_active,
       (SELECT count(*) FROM volunteers v WHERE v.sub_chapter_id = s.id AND v.status = 'active') AS volunteers,
       (SELECT count(*) FROM tasks t WHERE t.sub_chapter_id = s.id AND t.status IN ('todo','in_progress','blocked')) AS open_tasks,
       ${LEADS_SQL("sub")} AS leads
     FROM sub_chapters s JOIN chapters c ON c.id = s.chapter_id
     ${b.whereSql()}
     ORDER BY c.sort_order, c.name, s.name`,
    b.params,
  );
}

export async function getSubChapter(user: SessionUser, id: string): Promise<SubChapterRow | null> {
  const rows = await listSubChapters(user, { id, includeInactive: true });
  return rows[0] ?? null;
}

// ---------- options for forms & filters ----------
export interface UnitOptions {
  chapters: { id: string; name: string }[];
  subChapters: { id: string; name: string; chapter_id: string }[];
}

/**
 * Units the user can read ("read") or create records in ("write").
 * Only active units are returned.
 */
export async function getUnitOptions(user: SessionUser, mode: "read" | "write" = "read"): Promise<UnitOptions> {
  const bc = new SqlBuilder();
  const bs = new SqlBuilder();
  let chapCond: string;
  let subCond: string;
  if (mode === "read" || isGlobal(user)) {
    chapCond = chapterScopeSql(user, "c.id", bc.p.bind(bc));
    subCond = subChapterScopeSql(user, "s.id", "s.chapter_id", bs.p.bind(bs));
  } else if (user.role === "chapter_lead") {
    chapCond = user.chapterIds.length ? `c.id = ANY(${bc.p(user.chapterIds)}::uuid[])` : "FALSE";
    subCond = user.chapterIds.length ? `s.chapter_id = ANY(${bs.p(user.chapterIds)}::uuid[])` : "FALSE";
  } else if (user.role === "sub_chapter_lead") {
    const parents = Array.from(new Set(Object.values(user.subChapterParents)));
    chapCond = parents.length ? `c.id = ANY(${bc.p(parents)}::uuid[])` : "FALSE";
    subCond = user.subChapterIds.length ? `s.id = ANY(${bs.p(user.subChapterIds)}::uuid[])` : "FALSE";
  } else {
    chapCond = "FALSE";
    subCond = "FALSE";
  }
  const chapters = await query<UnitOptions["chapters"][number]>(
    `SELECT c.id, c.name
       FROM chapters c
      WHERE c.is_active AND ${chapCond} ORDER BY c.sort_order, c.name`,
    bc.params,
  );
  const subChapters = await query<UnitOptions["subChapters"][number]>(
    `SELECT s.id, s.name, s.chapter_id FROM sub_chapters s
      WHERE s.is_active AND ${subCond} ORDER BY s.name`,
    bs.params,
  );
  return { chapters, subChapters };
}

/** Loads the chapter id of a sub-chapter and verifies it belongs to the given chapter. */
export async function resolveUnit(
  chapterId: string,
  subChapterId: string | null,
): Promise<{ chapterId: string; subChapterId: string | null } | null> {
  if (subChapterId) {
    const row = await queryOne<{ chapter_id: string }>("SELECT chapter_id FROM sub_chapters WHERE id = $1", [subChapterId]);
    if (!row || row.chapter_id !== chapterId) return null;
  } else {
    const row = await queryOne("SELECT 1 FROM chapters WHERE id = $1", [chapterId]);
    if (!row) return null;
  }
  return { chapterId, subChapterId };
}
