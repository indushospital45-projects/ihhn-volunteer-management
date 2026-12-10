import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne, SqlBuilder, type Queryable } from "../db";
import { canViewDob, canViewRatings, scopeSql, type SessionUser } from "../permissions";
import { ratingColumns, ratingFilterSql, type RatingSummary } from "./rating-sql";
import { ensureGeneralArea, PROGRAM_AREAS_SQL } from "./program-assignments";
import { volunteerFullName, type VolunteerInput } from "../validation";
import type { CategoryChipData } from "../category-style";
import { CATEGORIES_JSON_SQL } from "./volunteer-categories";
import { SUPPORT_AREAS_JSON_SQL, type SupportAreaChip } from "./support-areas";

/** SQL: true when a required field of the volunteer form is empty (alias v). Mirrors missingVolunteerFields(). */
export const PROFILE_INCOMPLETE_SQL = `(v.first_name IS NULL OR v.last_name IS NULL OR v.email IS NULL OR v.phone IS NULL
  OR v.country IS NULL OR v.city IS NULL
  OR NOT EXISTS (SELECT 1 FROM volunteer_support_area_links xsal WHERE xsal.volunteer_id = v.id)
  OR (v.support_area_other IS NULL AND EXISTS (SELECT 1 FROM volunteer_support_area_links xsal JOIN support_areas xsa ON xsa.id = xsal.support_area_id
        WHERE xsal.volunteer_id = v.id AND xsa.is_other))
  OR v.profession IS NULL OR v.skills IS NULL OR v.hours_per_week IS NULL OR v.volunteer_format IS NULL
  OR NOT EXISTS (SELECT 1 FROM volunteer_category_links xvcl WHERE xvcl.volunteer_id = v.id))`;

export interface VolunteerFilters {
  q?: string | null;
  chapterId?: string | null;
  subChapterId?: string | null;
  status?: string | null;
  designation?: string | null;
  programId?: string | null;
  /** only volunteers assigned to this work area (of the chosen program, or of any program) */
  workAreaId?: string | null;
  /** only volunteers tagged on this event (the event must be in the user's scope) */
  eventId?: string | null;
  onboarding?: string | null;
  /** support areas: volunteers who chose ANY of these options */
  supportAreaIds?: string[] | null;
  /** volunteer categories: volunteers in ANY of these categories */
  categoryIds?: string[] | null;
  /** only volunteers with an active membership of this type (board / executive / non_executive)… */
  memberType?: string | null;
  /** …at this level: "affiliation", "chapter" or any (null). Either filter alone also works. */
  memberLevel?: string | null;
  hours?: string | null;
  format?: string | null;
  country?: string | null;
  province?: string | null;
  /** "1" = only profiles missing required fields */
  incomplete?: boolean | null;
  /** displayed star rating: "5", "4plus", "3plus", "2minus" or "none" (ignored for users who may not see ratings) */
  rating?: string | null;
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
  if (f.supportAreaIds?.length) {
    b.where(`EXISTS (SELECT 1 FROM volunteer_support_area_links fsal WHERE fsal.volunteer_id = v.id AND fsal.support_area_id = ANY(${b.p(f.supportAreaIds)}::uuid[]))`);
  }
  if (f.categoryIds?.length) {
    b.where(`EXISTS (SELECT 1 FROM volunteer_category_links fvcl WHERE fvcl.volunteer_id = v.id AND fvcl.category_id = ANY(${b.p(f.categoryIds)}::uuid[]))`);
  }
  if (f.memberType || f.memberLevel === "affiliation" || f.memberLevel === "chapter") {
    const conds = ["fum.volunteer_id = v.id", "fum.status = 'active'"];
    if (f.memberType) conds.push(`fum.member_type = ${b.p(f.memberType)}`);
    if (f.memberLevel === "affiliation") conds.push("fum.chapter_id IS NOT NULL");
    if (f.memberLevel === "chapter") conds.push("fum.sub_chapter_id IS NOT NULL");
    b.where(`EXISTS (SELECT 1 FROM unit_members fum WHERE ${conds.join(" AND ")})`);
  }
  if (f.hours) b.where(`v.hours_per_week = ${b.p(f.hours)}`);
  if (f.format) b.where(`v.volunteer_format = ${b.p(f.format)}`);
  if (f.country) b.where(`lower(v.country) = lower(${b.p(f.country)})`);
  if (f.province) b.where(`lower(v.province) = lower(${b.p(f.province)})`);
  if (f.incomplete) b.where(PROFILE_INCOMPLETE_SQL);
  if (f.rating && canViewRatings(user)) {
    const cond = ratingFilterSql(f.rating);
    if (cond) b.where(cond);
  }
  if (f.designation) b.where(`v.designation ILIKE ${b.p(`%${f.designation.trim()}%`)}`);
  // a volunteer's programs come from program assignments (team per work area, on the Program pages).
  // Program and work area filter the same assignment: Program = Annual Gala + Work area = Food shows exactly that team.
  if (f.programId || f.workAreaId) {
    const conds = ["pa.volunteer_id = v.id"];
    if (f.programId) conds.push(`pa.program_id = ${b.p(f.programId)}`);
    if (f.workAreaId) conds.push(`pa.work_area_id = ${b.p(f.workAreaId)}`);
    b.where(`EXISTS (SELECT 1 FROM program_assignments pa WHERE ${conds.join(" AND ")})`);
  }
  if (f.eventId) {
    b.where(`EXISTS (SELECT 1 FROM event_volunteers ev JOIN events e ON e.id = ev.event_id
      WHERE ev.volunteer_id = v.id AND ev.event_id = ${b.p(f.eventId)} AND ${scopeSql(user, "e.chapter_id", "e.sub_chapter_id", b.p.bind(b))})`);
  }
  if (f.from) b.where(`v.start_date >= ${b.p(f.from)}`);
  if (f.to) b.where(`v.start_date <= ${b.p(f.to)}`);
}

export interface VolunteerListRow extends RatingSummary {
  id: string;
  volunteer_code: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  country: string | null;
  province: string | null;
  city: string | null;
  /** "Which area would you like to support?" options, in display order */
  support_areas: SupportAreaChip[];
  /** description of "Other" (when ticked) */
  support_area_other: string | null;
  hours_per_week: string | null;
  volunteer_format: string | null;
  /** Volunteer Categories, in display order */
  categories: CategoryChipData[];
  profile_incomplete: boolean;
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
  /** "Annual Gala: Audio & sound management (area lead), General; …" */
  program_areas: string | null;
  /** number of events (in the user's scope) the volunteer is tagged on */
  event_count: number;
  updated_at: string;
}

const SORTS: Record<string, string> = {
  name: "v.full_name",
  code: "v.volunteer_code",
  chapter: "c.name, s.name, v.full_name",
  start: "v.start_date NULLS LAST, v.full_name",
  updated: "v.updated_at",
  status: "v.status, v.full_name",
  events: "event_count, v.full_name",
  // best first when descending; "Not rated yet" always last
  rating: "v.current_rating NULLS LAST, v.average_rating NULLS LAST, v.rating_count, v.full_name",
};

const LIST_COLUMNS = `
  v.id, v.volunteer_code, v.full_name, v.first_name, v.last_name, v.email, v.phone_code, v.phone,
  v.country, v.province, v.city, v.designation, v.profession,
  ${SUPPORT_AREAS_JSON_SQL} AS support_areas, v.support_area_other, v.hours_per_week, v.volunteer_format, ${PROFILE_INCOMPLETE_SQL} AS profile_incomplete,
  ${CATEGORIES_JSON_SQL} AS categories,
  v.status, v.onboarding_status, v.start_date, v.chapter_id, c.name AS chapter_name,
  v.sub_chapter_id, s.name AS sub_chapter_name, v.updated_at,
  (SELECT string_agg(r.name || ' – ' || COALESCE(ls.name, lc.name), '; ' ORDER BY r.sort_order)
     FROM leadership_assignments la JOIN leadership_roles r ON r.id = la.role_id
     JOIN chapters lc ON lc.id = la.chapter_id LEFT JOIN sub_chapters ls ON ls.id = la.sub_chapter_id
    WHERE la.volunteer_id = v.id AND la.status = 'active') AS leadership,
  (SELECT string_agg(DISTINCT p.name, ', ') FROM program_assignments pp JOIN programs p ON p.id = pp.program_id
    WHERE pp.volunteer_id = v.id AND NOT p.is_archived) AS programs,
  ${PROGRAM_AREAS_SQL("v.id")} AS program_areas`;

/**
 * LIST_COLUMNS plus the number of events the volunteer is tagged on, counting only events in the user's scope.
 * Adds parameters to `b`: build the WHERE clause (and run queries that only use its parameters, such as the
 * total count) before calling this.
 */
function listColumns(user: SessionUser, b: SqlBuilder): string {
  return `${LIST_COLUMNS}, ${ratingColumns(user)},
  (SELECT count(*) FROM event_volunteers ev JOIN events e ON e.id = ev.event_id
    WHERE ev.volunteer_id = v.id AND ${scopeSql(user, "e.chapter_id", "e.sub_chapter_id", b.p.bind(b))})::int AS event_count`;
}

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
  // ratings are internal: Viewers cannot sort by them
  const sortKey = opts.sort === "rating" && !canViewRatings(user) ? "name" : opts.sort || "name";
  const order = SORTS[sortKey] || SORTS.name;
  const dir = opts.dir === "desc" ? "DESC" : "ASC";
  const orderSql = order
    .split(",")
    .map((part) => (part.includes("NULLS") ? part.replace("NULLS", `${dir} NULLS`) : `${part.trim()} ${dir}`))
    .join(", ");
  const where = b.whereSql();
  const columns = listColumns(user, b);
  const rows = await query<VolunteerListRow>(
    `SELECT ${columns} ${FROM} ${where} ORDER BY ${orderSql}, v.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    b.params,
  );
  return { rows, total, page, pageSize };
}

/** All matching rows (for exports). */
export async function exportVolunteers(user: SessionUser, f: VolunteerFilters) {
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  const dob = canViewDob(user) ? "v.date_of_birth" : "NULL::date";
  const where = b.whereSql();
  const columns = listColumns(user, b);
  return query<VolunteerListRow & { date_of_birth: string | null; skills: string | null; current_responsibilities: string | null }>(
    `SELECT ${columns}, ${dob} AS date_of_birth, v.skills, v.current_responsibilities ${FROM} ${where}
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
}

export async function getVolunteer(user: SessionUser, id: string): Promise<VolunteerDetail | null> {
  const b = new SqlBuilder();
  b.where(`v.id = ${b.p(id)}`);
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  const where = b.whereSql();
  const columns = listColumns(user, b);
  const row = await queryOne<VolunteerDetail>(
    `SELECT ${columns}, v.date_of_birth, v.skills, v.current_responsibilities, v.notes, v.created_at
     ${FROM} ${where}`,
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

const VOLUNTEER_FIELDS: (keyof VolunteerInput)[] = [
  "full_name",
  "first_name",
  "last_name",
  "country",
  "province",
  "support_area_other",
  "hours_per_week",
  "volunteer_format",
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
  // full_name is derived from first + last name (a database trigger keeps it in sync).
  const full = volunteerFullName(data);
  const values = cols.map((k) => (k === "full_name" ? full : data[k] ?? null));
  const row = await queryOne<{ id: string; volunteer_code: string }>(
    `INSERT INTO volunteers (${cols.join(", ")}, created_by, updated_by)
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")}, $${cols.length + 1}, $${cols.length + 1})
     RETURNING id, volunteer_code`,
    [...values, user.id],
    client,
  );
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
}

/**
 * Adds a volunteer to programs (used by the import's "Programs" column). A program the volunteer is not yet in
 * gets an assignment to its "General" work area; existing assignments are kept. Returns the number added.
 */
export async function tagVolunteerOnPrograms(client: PoolClient, user: SessionUser, volunteerId: string, programIds: string[]): Promise<number> {
  let added = 0;
  for (const programId of Array.from(new Set(programIds))) {
    const already = await client.query("SELECT 1 FROM program_assignments WHERE program_id = $1 AND volunteer_id = $2 LIMIT 1", [programId, volunteerId]);
    if (already.rowCount) continue;
    const general = await ensureGeneralArea(client, programId);
    const res = await client.query(
      "INSERT INTO program_assignments (program_id, volunteer_id, work_area_id, created_by) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
      [programId, volunteerId, general, user.id],
    );
    added += res.rowCount ?? 0;
  }
  return added;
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

/** Distinct countries / provinces of volunteers in scope (filter options). */
export async function volunteerPlaceOptions(user: SessionUser): Promise<{ countries: string[]; provinces: string[] }> {
  const b = new SqlBuilder();
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  const rows = await query<{ kind: string; value: string }>(
    `SELECT DISTINCT 'country' AS kind, initcap(btrim(v.country)) AS value FROM volunteers v ${b.whereSql()} AND v.country IS NOT NULL
     UNION
     SELECT DISTINCT 'province', initcap(btrim(v.province)) FROM volunteers v ${b.whereSql()} AND v.province IS NOT NULL
     ORDER BY 2 LIMIT 2000`,
    b.params,
  );
  return {
    countries: rows.filter((r) => r.kind === "country").map((r) => r.value),
    provinces: rows.filter((r) => r.kind === "province").map((r) => r.value),
  };
}
