import "server-only";
import { query, queryOne, SqlBuilder } from "../db";
import { scopeSql, type SessionUser } from "../permissions";
import { ratingColumns, type RatingSummary } from "./rating-sql";

export interface LeadershipRole {
  id: string;
  name: string;
  level: "chapter" | "sub_chapter" | "any";
  max_active_per_unit: number | null;
  sort_order: number;
  is_active: boolean;
  active_count: number;
}

export async function listRoles(includeInactive = false): Promise<LeadershipRole[]> {
  return query<LeadershipRole>(
    `SELECT r.*, (SELECT count(*) FROM leadership_assignments la WHERE la.role_id = r.id AND la.status = 'active') AS active_count
       FROM leadership_roles r ${includeInactive ? "" : "WHERE r.is_active"}
      ORDER BY r.sort_order, r.name`,
  );
}

export interface LeadershipRow extends RatingSummary {
  id: string;
  volunteer_id: string;
  volunteer_name: string;
  volunteer_code: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  role_id: string;
  role_name: string;
  role_level: string;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  start_date: string;
  end_date: string | null;
  status: "active" | "ended";
  notes: string | null;
}

export interface LeadershipFilters {
  status?: string | null;
  roleId?: string | null;
  chapterId?: string | null;
  subChapterId?: string | null;
  volunteerId?: string | null;
  q?: string | null;
  /** only chapter-level (true) / only sub-chapter-level (false) */
  chapterLevel?: boolean;
}

export async function listLeadership(user: SessionUser, f: LeadershipFilters = {}): Promise<LeadershipRow[]> {
  const b = new SqlBuilder();
  b.where(scopeSql(user, "la.chapter_id", "la.sub_chapter_id", b.p.bind(b)));
  if (f.status) b.where(`la.status = ${b.p(f.status)}`);
  if (f.roleId) b.where(`la.role_id = ${b.p(f.roleId)}`);
  if (f.chapterId) b.where(`la.chapter_id = ${b.p(f.chapterId)}`);
  if (f.subChapterId) b.where(`la.sub_chapter_id = ${b.p(f.subChapterId)}`);
  if (f.volunteerId) b.where(`la.volunteer_id = ${b.p(f.volunteerId)}`);
  if (f.chapterLevel === true) b.where("la.sub_chapter_id IS NULL");
  if (f.chapterLevel === false) b.where("la.sub_chapter_id IS NOT NULL");
  if (f.q) b.where(`v.full_name ILIKE ${b.p(`%${f.q}%`)}`);
  return query<LeadershipRow>(
    `SELECT la.id, la.volunteer_id, v.full_name AS volunteer_name, v.volunteer_code, v.email, v.phone_code, v.phone,
            la.role_id, r.name AS role_name, r.level AS role_level,
            la.chapter_id, c.name AS chapter_name, la.sub_chapter_id, s.name AS sub_chapter_name,
            la.start_date, la.end_date, la.status, la.notes, ${ratingColumns(user)}
       FROM leadership_assignments la
       JOIN volunteers v ON v.id = la.volunteer_id
       JOIN leadership_roles r ON r.id = la.role_id
       JOIN chapters c ON c.id = la.chapter_id
       LEFT JOIN sub_chapters s ON s.id = la.sub_chapter_id
       ${b.whereSql()}
      ORDER BY la.status, c.sort_order, c.name, s.name NULLS FIRST, r.sort_order, v.full_name
      LIMIT 5000`,
    b.params,
  );
}

export async function getAssignment(id: string) {
  return queryOne<{
    id: string;
    volunteer_id: string;
    role_id: string;
    chapter_id: string;
    sub_chapter_id: string | null;
    start_date: string;
    end_date: string | null;
    status: string;
    notes: string | null;
  }>("SELECT * FROM leadership_assignments WHERE id = $1", [id]);
}

/**
 * Business rules for a new leadership assignment. Returns an error message or null.
 * - role must be active and match the unit level
 * - volunteer must belong to the unit (chapter, and sub-chapter for sub-chapter roles) and not be inactive
 * - max_active_per_unit must not be exceeded
 */
export async function checkAssignmentRules(input: {
  volunteer_id: string;
  role_id: string;
  chapter_id: string;
  sub_chapter_id: string | null;
}): Promise<string | null> {
  const role = await queryOne<{ name: string; level: string; max_active_per_unit: number | null; is_active: boolean }>(
    "SELECT name, level, max_active_per_unit, is_active FROM leadership_roles WHERE id = $1",
    [input.role_id],
  );
  if (!role || !role.is_active) return "The selected role is not available.";
  if (role.level === "chapter" && input.sub_chapter_id) return `"${role.name}" is an affiliation role. Do not select a chapter.`;
  if (role.level === "sub_chapter" && !input.sub_chapter_id) return `"${role.name}" is a chapter role. Select a chapter.`;

  const vol = await queryOne<{ chapter_id: string; sub_chapter_id: string | null; status: string; full_name: string }>(
    "SELECT chapter_id, sub_chapter_id, status, full_name FROM volunteers WHERE id = $1",
    [input.volunteer_id],
  );
  if (!vol) return "Volunteer not found.";
  if (vol.status === "inactive") return `${vol.full_name} is inactive. Reactivate the volunteer first.`;
  if (vol.chapter_id !== input.chapter_id) return `${vol.full_name} is not a member of this affiliation.`;
  if (input.sub_chapter_id && vol.sub_chapter_id !== input.sub_chapter_id) {
    return `${vol.full_name} is not a member of this chapter.`;
  }

  if (role.max_active_per_unit) {
    const count = await queryOne<{ n: number }>(
      `SELECT count(*) AS n FROM leadership_assignments
        WHERE role_id = $1 AND chapter_id = $2 AND status = 'active'
          AND sub_chapter_id IS NOT DISTINCT FROM $3::uuid`,
      [input.role_id, input.chapter_id, input.sub_chapter_id],
    );
    if ((count?.n ?? 0) >= role.max_active_per_unit) {
      return `This unit already has ${role.max_active_per_unit === 1 ? "an active" : role.max_active_per_unit + " active"} "${role.name}". End the current assignment first.`;
    }
  }
  return null;
}
