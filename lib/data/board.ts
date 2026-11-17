import "server-only";
import { query, queryOne, SqlBuilder } from "../db";
import { chapterScopeSql, type SessionUser } from "../permissions";

export interface BoardMemberRow {
  id: string;
  chapter_id: string;
  chapter_name: string;
  full_name: string;
  position: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  city: string | null;
  profession: string | null;
  organization: string | null;
  linkedin_url: string | null;
  bio: string | null;
  expertise: string | null;
  term_start: string | null;
  term_end: string | null;
  status: "active" | "former";
  sort_order: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS = `
  b.id, b.chapter_id, c.name AS chapter_name, b.full_name, b.position, b.email,
  b.phone_code, b.phone, b.city, b.profession, b.organization, b.linkedin_url, b.bio, b.expertise,
  b.term_start, b.term_end, b.status, b.sort_order, b.notes, b.created_at, b.updated_at`;
const FROM = "FROM board_members b JOIN chapters c ON c.id = b.chapter_id";

export async function listBoardMembers(user: SessionUser, chapterId: string): Promise<BoardMemberRow[]> {
  const b = new SqlBuilder();
  b.where(chapterScopeSql(user, "b.chapter_id", b.p.bind(b)));
  b.where(`b.chapter_id = ${b.p(chapterId)}`);
  return query<BoardMemberRow>(
    `SELECT ${COLUMNS} ${FROM} ${b.whereSql()}
      ORDER BY b.status, b.sort_order, b.term_start NULLS LAST, b.full_name`,
    b.params,
  );
}

export async function getBoardMember(user: SessionUser, id: string): Promise<BoardMemberRow | null> {
  const b = new SqlBuilder();
  b.where(chapterScopeSql(user, "b.chapter_id", b.p.bind(b)));
  b.where(`b.id = ${b.p(id)}`);
  return queryOne<BoardMemberRow>(`SELECT ${COLUMNS} ${FROM} ${b.whereSql()}`, b.params);
}

