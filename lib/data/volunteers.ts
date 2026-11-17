import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne, SqlBuilder, type Queryable } from "../db";
import { canViewDob, scopeSql, type SessionUser } from "../permissions";
import type { VolunteerInput } from "../validation";

export interface VolunteerFilters {
  q?: string | null;
  chapterId?: string | null;
  subChapterId?: string | null;
  status?: string | null;
  designation?: string | null;
  programId?: string | null;
  onboarding?: string | null;
  from?: string | null; // start date range
  to?: string | null;
}

/** Adds volunteer filter conditions. Expects aliases v (volunteers) and c (chapters). */
export function applyVolunteerFilters(b: SqlBuilder, user: SessionUser, f: VolunteerFilters) {
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  if (f.q) {
    const like = b.p(`%${f.q.trim()}%`);
    b.where(`(v.full_name ILIKE ${like} OR v.email ILIKE ${like} OR v.volunteer_code ILIKE ${like} OR v.phone ILIKE ${like})`);
  }
  if (f.chapterId) b.where(`v.chapter_id = ${b.p(f.chapterId)}`);
  if (f.subChapterId) b.where(`v.sub_chapter_id = ${b.p(f.subChapterId)}`);
  if (f.status) b.where(`v.status = ${b.p(f.status)}`);
  if (f.onboarding) b.where(`v.onboarding_status = ${b.p(f.onboarding)}`);
  if (f.designation) b.where(`v.designation ILIKE ${b.p(`%${f.designation.trim()}%`)}`);
  if (f.programId) b.where(`EXISTS (SELECT 1 FROM volunteer_programs vp WHERE vp.volunteer_id = v.id AND vp.program_id = ${b.p(f.programId)})`);
  if (f.from) b.where(`v.start_date >= ${b.p(f.from)}`);
  if (f.to) b.where(`v.start_date <= ${b.p(f.to)}`);
}

export interface VolunteerListRow {
  id: string;
  volunteer_code: string;
  full_name: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  city: string | null;
  designation: string | null;
  profession: string | null;
  status: string;
  onboarding_status: string;
  start_date: string | null;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  leadership: string | null;
  programs: string | null;
  updated_at: string;
}

const SORTS: Record<string, string> = {
  name: "v.full_name",
  code: "v.volunteer_code",
  chapter: "c.name, s.name, v.full_name",
  start: "v.start_date NULLS LAST, v.full_name",
  updated: "v.updated_at",
  status: "v.status, v.full_name",
};

const LIST_COLUMNS = `
  v.id, v.volunteer_code, v.full_name, v.email, v.phone_code, v.phone, v.city, v.designation, v.profession,
  v.status, v.onboarding_status, v.start_date, v.chapter_id, c.name AS chapter_name,
  v.sub_chapter_id, s.name AS sub_chapter_name, v.updated_at,
  (SELECT string_agg(r.name || ' – ' || COALESCE(ls.name, lc.name), '; ' ORDER BY r.sort_order)
     FROM leadership_assignments la JOIN leadership_roles r ON r.id = la.role_id
     JOIN chapters lc ON lc.id = la.chapter_id LEFT JOIN sub_chapters ls ON ls.id = la.sub_chapter_id
    WHERE la.volunteer_id = v.id AND la.status = 'active') AS leadership,
  (SELECT string_agg(p.name, ', ' ORDER BY p.name) FROM volunteer_programs vp JOIN programs p ON p.id = vp.program_id
    WHERE vp.volunteer_id = v.id) AS programs`;

const FROM = `FROM volunteers v
  JOIN chapters c ON c.id = v.chapter_id
  LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id`;

export async function listVolunteers(
  user: SessionUser,
  f: VolunteerFilters,
  opts: { sort?: string; dir?: string; page?: number; pageSize?: number } = {},
): Promise<{ rows: VolunteerListRow[]; total: number; page: number; pageSize: number }> {
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  const pageSize = Math.min(Math.max(opts.pageSize || 25, 5), 100);
  const totalRow = await queryOne<{ n: number }>(`SELECT count(*) AS n ${FROM} ${b.whereSql()}`, b.params);
  const total = totalRow?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(opts.page || 1, 1), pages);
  const order = SORTS[opts.sort || "name"] || SORTS.name;
  const dir = opts.dir === "desc" ? "DESC" : "ASC";
  const orderSql = order
    .split(",")
    .map((part) => (part.includes("NULLS") ? part.replace("NULLS", `${dir} NULLS`) : `${part.trim()} ${dir}`))
    .join(", ");
  const rows = await query<VolunteerListRow>(
    `SELECT ${LIST_COLUMNS} ${FROM} ${b.whereSql()} ORDER BY ${orderSql}, v.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    b.params,
  );
  return { rows, total, page, pageSize };
}

/** All matching rows (for exports). */
export async function exportVolunteers(user: SessionUser, f: VolunteerFilters) {
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  const dob = canViewDob(user) ? "v.date_of_birth" : "NULL::date";
  return query<VolunteerListRow & { date_of_birth: string | null; skills: string | null; current_responsibilities: string | null }>(
    `SELECT ${LIST_COLUMNS}, ${dob} AS date_of_birth, v.skills, v.current_responsibilities ${FROM} ${b.whereSql()}
     ORDER BY c.sort_order, c.name, s.name NULLS FIRST, v.full_name LIMIT 20000`,
    b.params,
  );
}

export interface VolunteerDetail extends VolunteerListRow {
  date_of_birth: string | null;
  skills: string | null;
  current_responsibilities: string | null;
  notes: string | null;
  created_at: string;
  program_ids: string[];
}

export async function getVolunteer(user: SessionUser, id: string): Promise<VolunteerDetail | null> {
  const b = new SqlBuilder();
  b.where(`v.id = ${b.p(id)}`);
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  const row = await queryOne<VolunteerDetail>(
    `SELECT ${LIST_COLUMNS}, v.date_of_birth, v.skills, v.current_responsibilities, v.notes, v.created_at,
       ARRAY(SELECT program_id FROM volunteer_programs WHERE volunteer_id = v.id)::text[] AS program_ids
     ${FROM} ${b.whereSql()}`,
    b.params,
  );
  if (row && !canViewDob(user)) row.date_of_birth = null;
  if (row && user.role === "viewer") row.notes = null;
  return row;
}

export interface DuplicateCandidate {
  id: string;
  volunteer_code: string;
  full_name: string;
  email: string | null;
  chapter_name: string;
  reason: string;
}

/** Finds likely duplicates (same email, same phone, or same name + date of birth / phone). Not scoped: duplicates matter organisation-wide. */
export async function findDuplicates(
  input: { full_name: string; email: string | null; phone: string | null; date_of_birth: string | null },
  excludeId?: string | null,
  client?: Queryable,
): Promise<DuplicateCandidate[]> {
  const b = new SqlBuilder();
  const conds: string[] = [];
  if (input.email) conds.push(`(lower(v.email) = lower(${b.p(input.email)}))`);
  const digits = (input.phone || "").replace(/\D/g, "");
  if (digits.length >= 6) conds.push(`(regexp_replace(COALESCE(v.phone,''), '\\D', '', 'g') = ${b.p(digits)})`);
  if (input.full_name && input.date_of_birth) {
    conds.push(`(lower(trim(v.full_name)) = lower(trim(${b.p(input.full_name)})) AND v.date_of_birth = ${b.p(input.date_of_birth)})`);
  }
  if (!conds.length) return [];
  const exclude = excludeId ? `AND v.id <> ${b.p(excludeId)}` : "";
  const nameP = b.p(input.full_name || "");
  const emailP = b.p(input.email || "");
  return query<DuplicateCandidate>(
    `SELECT v.id, v.volunteer_code, v.full_name, v.email, c.name AS chapter_name,
       CASE WHEN v.email IS NOT NULL AND lower(v.email) = lower(${emailP}) THEN 'Same email'
            WHEN lower(trim(v.full_name)) = lower(trim(${nameP})) THEN 'Same name and date of birth'
            ELSE 'Same phone number' END AS reason
     FROM volunteers v JOIN chapters c ON c.id = v.chapter_id
     WHERE (${conds.join(" OR ")}) ${exclude}
     LIMIT 10`,
    b.params,
    client,
  );
}

type VolunteerData = Omit<VolunteerInput, "program_ids">;

const VOLUNTEER_FIELDS: (keyof VolunteerData)[] = [
  "full_name",
  "email",
  "phone_code",
  "phone",
  "chapter_id",
  "sub_chapter_id",
  "city",
  "designation",
  "profession",
  "date_of_birth",
  "start_date",
  "status",
  "onboarding_status",
  "skills",
  "current_responsibilities",
  "notes",
];

export async function insertVolunteer(client: PoolClient, user: SessionUser, data: VolunteerInput): Promise<{ id: string; volunteer_code: string }> {
  const cols = VOLUNTEER_FIELDS;
  const values = cols.map((k) => data[k] ?? null);
  const row = await queryOne<{ id: string; volunteer_code: string }>(
    `INSERT INTO volunteers (${cols.join(", ")}, created_by, updated_by)
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}, $${cols.length + 1}, $${cols.length + 1})
     RETURNING id, volunteer_code`,
    [...values, user.id],
    client,
  );
  await setVolunteerPrograms(client, row!.id, data.program_ids);
  return row!;
}

export async function updateVolunteerRow(
  client: PoolClient,
  user: SessionUser,
  id: string,
  data: Partial<VolunteerInput>,
): Promise<void> {
  const b = new SqlBuilder();
  const sets: string[] = [];
  for (const k of VOLUNTEER_FIELDS) {
    if (data[k] !== undefined) sets.push(`${k} = ${b.p(data[k])}`);
  }
  sets.push(`updated_by = ${b.p(user.id)}`);
  await query(`UPDATE volunteers SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params, client);
  if (data.program_ids) await setVolunteerPrograms(client, id, data.program_ids);
}

async function setVolunteerPrograms(client: PoolClient, volunteerId: string, programIds: string[]) {
  await query("DELETE FROM volunteer_programs WHERE volunteer_id = $1 AND NOT (program_id = ANY($2::uuid[]))", [volunteerId, programIds], client);
  if (programIds.length) {
    await query(
      `INSERT INTO volunteer_programs (volunteer_id, program_id)
       SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING`,
      [volunteerId, programIds],
      client,
    );
  }
}

/** Minimal list for pickers (assignees, leadership, coordinators). */
export async function volunteerOptions(
  user: SessionUser,
  opts: { chapterId?: string | null; subChapterId?: string | null; activeOnly?: boolean } = {},
): Promise<{ id: string; full_name: string; volunteer_code: string; chapter_id: string; sub_chapter_id: string | null; unit: string }[]> {
  const b = new SqlBuilder();
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  if (opts.chapterId) b.where(`v.chapter_id = ${b.p(opts.chapterId)}`);
  if (opts.subChapterId) b.where(`v.sub_chapter_id = ${b.p(opts.subChapterId)}`);
  if (opts.activeOnly !== false) b.where("v.status <> 'inactive'");
  return query(
    `SELECT v.id, v.full_name, v.volunteer_code, v.chapter_id, v.sub_chapter_id,
            c.name || COALESCE(' / ' || s.name, '') AS unit
       FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
       ${b.whereSql()} ORDER BY v.full_name LIMIT 2000`,
    b.params,
  );
}
