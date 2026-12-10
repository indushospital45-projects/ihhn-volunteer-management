// Role-based access control. All checks here are enforced on the server.

export const ROLES = ["super_admin", "global_admin", "chapter_lead", "sub_chapter_lead", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super Admin",
  global_admin: "Global Administrator",
  // Screen names: "Affiliation" = table chapters, "Chapter" = table sub_chapters (role keys unchanged).
  chapter_lead: "Affiliation Lead",
  sub_chapter_lead: "Chapter Lead",
  viewer: "Viewer / Read-Only",
};

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  /** Chapters the user is scoped to (chapter leads, scoped viewers). */
  chapterIds: string[];
  /** Sub-chapters the user is scoped to (sub-chapter leads, scoped viewers). */
  subChapterIds: string[];
  /** Parent chapter of every sub-chapter in subChapterIds. */
  subChapterParents: Record<string, string>;
}

export function isGlobal(u: SessionUser): boolean {
  return u.role === "super_admin" || u.role === "global_admin";
}

/** True when the user can read every chapter (global roles or an un-scoped viewer). */
export function readsEverything(u: SessionUser): boolean {
  return isGlobal(u) || (u.role === "viewer" && u.chapterIds.length === 0 && u.subChapterIds.length === 0);
}

export function canWrite(u: SessionUser): boolean {
  return u.role !== "viewer";
}

export function canManageUsers(u: SessionUser): boolean {
  return isGlobal(u);
}

/** Main chapters, programs, leadership roles, settings, imports of structure. */
export function canManageReference(u: SessionUser): boolean {
  return isGlobal(u);
}

export function canViewDob(u: SessionUser): boolean {
  return u.role !== "viewer";
}

/** Program "Admin Notes" are internal: hidden from Viewer / read-only users on screen and in exports. */
export function canViewAdminNotes(u: SessionUser): boolean {
  return u.role !== "viewer";
}

export function canReadChapter(u: SessionUser, chapterId: string): boolean {
  if (readsEverything(u)) return true;
  if (u.chapterIds.includes(chapterId)) return true;
  return Object.values(u.subChapterParents).includes(chapterId);
}

export function canReadUnit(u: SessionUser, chapterId: string, subChapterId: string | null): boolean {
  if (readsEverything(u)) return true;
  if (u.chapterIds.includes(chapterId)) return true;
  if (subChapterId && u.subChapterIds.includes(subChapterId)) return true;
  return false;
}

/** Can edit the chapter record itself and create sub-chapters under it. */
export function canManageChapter(u: SessionUser, chapterId: string): boolean {
  if (isGlobal(u)) return true;
  return u.role === "chapter_lead" && u.chapterIds.includes(chapterId);
}

/** Can manage records (volunteers, tasks, leadership, programs links) in a unit. */
export function canManageUnit(u: SessionUser, chapterId: string, subChapterId: string | null): boolean {
  if (isGlobal(u)) return true;
  if (u.role === "chapter_lead") return u.chapterIds.includes(chapterId);
  if (u.role === "sub_chapter_lead") return !!subChapterId && u.subChapterIds.includes(subChapterId);
  return false;
}

/** Can edit the sub-chapter record itself. */
export function canManageSubChapter(u: SessionUser, chapterId: string, subChapterId: string): boolean {
  return canManageUnit(u, chapterId, subChapterId);
}

/**
 * SQL condition restricting rows to the user's readable scope.
 * `chapterCol` / `subCol` are qualified column names, e.g. "v.chapter_id".
 */
export function scopeSql(
  u: SessionUser,
  chapterCol: string,
  subCol: string | null,
  p: (v: unknown) => string,
): string {
  if (readsEverything(u)) return "TRUE";
  const parts: string[] = [];
  if (u.chapterIds.length) parts.push(`${chapterCol} = ANY(${p(u.chapterIds)}::uuid[])`);
  if (u.subChapterIds.length && subCol) parts.push(`${subCol} = ANY(${p(u.subChapterIds)}::uuid[])`);
  return parts.length ? `(${parts.join(" OR ")})` : "FALSE";
}

/** Condition for chapter rows (alias c) visible to the user. */
export function chapterScopeSql(u: SessionUser, idCol: string, p: (v: unknown) => string): string {
  if (readsEverything(u)) return "TRUE";
  const ids = Array.from(new Set([...u.chapterIds, ...Object.values(u.subChapterParents)]));
  return ids.length ? `${idCol} = ANY(${p(ids)}::uuid[])` : "FALSE";
}

/** Condition for sub-chapter rows visible to the user. */
export function subChapterScopeSql(u: SessionUser, idCol: string, chapterCol: string, p: (v: unknown) => string): string {
  if (readsEverything(u)) return "TRUE";
  const parts: string[] = [];
  if (u.chapterIds.length) parts.push(`${chapterCol} = ANY(${p(u.chapterIds)}::uuid[])`);
  if (u.subChapterIds.length) parts.push(`${idCol} = ANY(${p(u.subChapterIds)}::uuid[])`);
  return parts.length ? `(${parts.join(" OR ")})` : "FALSE";
}

// ---------- work areas & program plans ----------

/** Work areas, plan set-up (start month) and deleting plans: administrators only. */
export function canManagePlans(u: SessionUser): boolean {
  return isGlobal(u);
}

/**
 * Can tag this volunteer / chapter / sub-chapter on a program plan (and remove such tags).
 * Chapter leads: anything in their chapter(s). Sub-chapter leads: their sub-chapter and its volunteers
 * (not the whole main chapter). Viewers: nothing.
 */
export function canTagUnit(u: SessionUser, chapterId: string, subChapterId: string | null): boolean {
  return canManageUnit(u, chapterId, subChapterId);
}

/**
 * SQL condition: a plan tag row (aliases t = program_plan_assignees, tv = tagged volunteer,
 * ts = tagged sub-chapter) is visible to the user. Volunteers outside the user's scope are never shown.
 */
export function planTagScopeSql(u: SessionUser, p: (v: unknown) => string): string {
  if (readsEverything(u)) return "TRUE";
  return `((t.volunteer_id IS NOT NULL AND ${scopeSql(u, "tv.chapter_id", "tv.sub_chapter_id", p)})
        OR (t.chapter_id IS NOT NULL AND ${chapterScopeSql(u, "t.chapter_id", p)})
        OR (t.sub_chapter_id IS NOT NULL AND ${subChapterScopeSql(u, "ts.id", "ts.chapter_id", p)}))`;
}

// ---------- volunteer ratings ----------

/** Star ratings and rating comments are internal: hidden from Viewer / read-only users (screens, exports, history). */
export function canViewRatings(u: SessionUser): boolean {
  return u.role !== "viewer";
}

/**
 * Can rate a volunteer in this unit. Administrators: anyone. Affiliation Leads: volunteers in their Affiliation.
 * Chapter Leads: volunteers in their Chapter. Viewers: no one. Rating one's own volunteer record is refused
 * separately (see isOwnVolunteerRecord), since it needs the volunteer's email.
 */
export function canRateVolunteer(u: SessionUser, chapterId: string, subChapterId: string | null): boolean {
  return canViewRatings(u) && canManageUnit(u, chapterId, subChapterId);
}

/** Users and volunteers are not linked by id: a user's own volunteer record is the one with the same email. */
export function isOwnVolunteerRecord(u: SessionUser, volunteerEmail: string | null): boolean {
  return !!volunteerEmail && volunteerEmail.trim().toLowerCase() === u.email.trim().toLowerCase();
}

// ---------- program assignments (team per work area) ----------

/**
 * Can assign this volunteer to a program's work areas (and change or remove such assignments).
 * Administrators: anyone. Affiliation Leads: volunteers in their Affiliation. Chapter Leads: volunteers in their
 * Chapter. Viewers: no one. The program itself must also be open to the user (see planAccess().tag).
 */
export function canAssignVolunteer(u: SessionUser, chapterId: string, subChapterId: string | null): boolean {
  return canTagUnit(u, chapterId, subChapterId);
}

/** Phone numbers and email addresses on team lists: hidden from Viewer / read-only users. */
export function canViewContactDetails(u: SessionUser): boolean {
  return u.role !== "viewer";
}
