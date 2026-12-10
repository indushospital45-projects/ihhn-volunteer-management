import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne, SqlBuilder, type Queryable } from "../db";
import { ApiError, forbidden } from "../api";
import { audit } from "../audit";
import {
  canTagUnit,
  canWrite,
  isGlobal,
  planTagScopeSql,
  scopeSql,
  type SessionUser,
} from "../permissions";
import { monthEnd, monthLabel, planMonthStart, type TagKind } from "../constants";
import { ACTIVE_ROLES_SQL } from "./program-assignments";

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

export interface PlanRow {
  program_id: string;
  start_month: string;
  /** the program's duration: the plan has exactly this many months */
  duration_months: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export async function getPlan(programId: string): Promise<PlanRow | null> {
  return queryOne<PlanRow>(
    `SELECT pp.program_id, pp.start_month, p.duration_months, pp.notes, pp.created_at, pp.updated_at
       FROM program_plans pp JOIN programs p ON p.id = pp.program_id WHERE pp.program_id = $1`,
    [programId],
  );
}

/**
 * Moves the plan to a new start month (month 1). Every activity stays in its plan month; due dates move by
 * the same number of months. Returns a summary for the audit log, or null when nothing changed.
 */
export async function movePlanStart(client: Queryable, user: SessionUser, programId: string, newStartMonth: string): Promise<{ from: string; to: string; summary: string } | null> {
  const plan = await queryOne<{ start_month: string }>("SELECT start_month FROM program_plans WHERE program_id = $1 FOR UPDATE", [programId], client);
  if (!plan || plan.start_month === newStartMonth) return null;
  // plan first: the due-date trigger checks against the plan's start month
  await query("UPDATE program_plans SET start_month = $2 WHERE program_id = $1", [programId, newStartMonth], client);
  const [y1, m1] = plan.start_month.split("-").map(Number);
  const [y2, m2] = newStartMonth.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1);
  const res = await query<{ id: string }>(
    "UPDATE program_plan_activities SET due_date = (due_date + make_interval(months => $2))::date, updated_by = $3 WHERE program_id = $1 AND due_date IS NOT NULL RETURNING id",
    [programId, months, user.id],
    client,
  );
  const moved = res.length ? ` (${res.length} due date${res.length === 1 ? "" : "s"} moved by ${months} month${Math.abs(months) === 1 ? "" : "s"})` : "";
  return { from: plan.start_month, to: newStartMonth, summary: `start month ${monthLabel(plan.start_month)} → ${monthLabel(newStartMonth)}${moved}` };
}

/** Plan activities in months after `duration` (they block shortening the program). */
export async function activitiesBeyond(programId: string, duration: number, client?: Queryable): Promise<{ id: string; title: string; month_no: number; month_start: string }[]> {
  return query(
    `SELECT a.id, a.title, a.month_no, (pp.start_month + make_interval(months => a.month_no - 1))::date AS month_start
       FROM program_plan_activities a JOIN program_plans pp ON pp.program_id = a.program_id
      WHERE a.program_id = $1 AND a.month_no > $2
      ORDER BY a.month_no, a.sort_order, a.title`,
    [programId, duration],
    client,
  );
}

// ---------------------------------------------------------------------------
// Tags (tagged volunteers, management leads, chapters and sub-chapters)
// ---------------------------------------------------------------------------

export interface TagRow {
  row_id: string;
  activity_id: string | null;
  kind: TagKind;
  target_id: string;
  name: string;
  code: string | null;
  unit: string;
  chapter_id: string;
  sub_chapter_id: string | null;
  roles: string | null;
  active: boolean;
  work_area_id: string | null;
  work_area_name: string | null;
}

/** A tagged person or team with every work area they handle. */
export interface TagGroup {
  kind: TagKind;
  id: string;
  name: string;
  code: string | null;
  unit: string;
  chapter_id: string;
  sub_chapter_id: string | null;
  roles: string | null;
  active: boolean;
  work_areas: { id: string; name: string }[];
}

// ACTIVE_ROLES_SQL: management roles a volunteer currently holds (defined in program-assignments.ts)

/** Joins needed by planTagScopeSql (aliases t, tv, ts) plus labels. */
const TAG_FROM = `FROM program_plan_assignees t
  LEFT JOIN volunteers tv ON tv.id = t.volunteer_id
  LEFT JOIN sub_chapters ts ON ts.id = t.sub_chapter_id
  LEFT JOIN chapters tc ON tc.id = COALESCE(t.chapter_id, ts.chapter_id, tv.chapter_id)
  LEFT JOIN sub_chapters tvs ON tvs.id = tv.sub_chapter_id
  LEFT JOIN work_areas tw ON tw.id = t.work_area_id`;

const TAG_COLUMNS = `t.id AS row_id, t.activity_id,
  CASE WHEN t.volunteer_id IS NOT NULL THEN 'volunteer' WHEN t.chapter_id IS NOT NULL THEN 'chapter' ELSE 'sub_chapter' END AS kind,
  COALESCE(t.volunteer_id, t.chapter_id, t.sub_chapter_id) AS target_id,
  COALESCE(tv.full_name, ts.name, tc.name) AS name,
  tv.volunteer_code AS code,
  CASE WHEN t.volunteer_id IS NOT NULL THEN tc.name || COALESCE(' / ' || tvs.name, '')
       WHEN t.sub_chapter_id IS NOT NULL THEN tc.name || ' / ' || ts.name || ' (whole team)'
       ELSE tc.name || ' (whole affiliation)' END AS unit,
  tc.id AS chapter_id,
  COALESCE(ts.id, tv.sub_chapter_id) AS sub_chapter_id,
  CASE WHEN t.volunteer_id IS NOT NULL THEN ${ACTIVE_ROLES_SQL("t.volunteer_id")} END AS roles,
  CASE WHEN t.volunteer_id IS NOT NULL THEN tv.status = 'active'
       WHEN t.sub_chapter_id IS NOT NULL THEN ts.is_active ELSE tc.is_active END AS active,
  t.work_area_id, tw.name AS work_area_name`;

/** Tags the user may see, for a program's activities and / or the program itself. */
export async function listTags(
  user: SessionUser,
  f: { programId?: string; activityIds?: string[]; programLevel?: boolean },
): Promise<TagRow[]> {
  const b = new SqlBuilder();
  b.where(planTagScopeSql(user, b.p.bind(b)));
  if (f.programId) b.where(`t.program_id = ${b.p(f.programId)}`);
  if (f.activityIds) b.where(`t.activity_id = ANY(${b.p(f.activityIds)}::uuid[])`);
  if (f.programLevel) b.where("t.activity_id IS NULL");
  if (!f.programId && !f.activityIds) return [];
  return query<TagRow>(
    `SELECT ${TAG_COLUMNS} ${TAG_FROM} ${b.whereSql()}
      ORDER BY CASE WHEN t.chapter_id IS NOT NULL THEN 0 WHEN t.sub_chapter_id IS NOT NULL THEN 1 ELSE 2 END,
               COALESCE(tv.full_name, ts.name, tc.name), tw.sort_order NULLS FIRST`,
    b.params,
  );
}

/** Collapses one-row-per-work-area tags into one entry per person / team. */
export function groupTags(rows: TagRow[]): TagGroup[] {
  const map = new Map<string, TagGroup>();
  for (const r of rows) {
    const key = `${r.kind}:${r.target_id}`;
    let g = map.get(key);
    if (!g) {
      g = { kind: r.kind, id: r.target_id, name: r.name, code: r.code, unit: r.unit, chapter_id: r.chapter_id, sub_chapter_id: r.sub_chapter_id, roles: r.roles, active: r.active, work_areas: [] };
      map.set(key, g);
    }
    if (r.work_area_id && r.work_area_name) g.work_areas.push({ id: r.work_area_id, name: r.work_area_name });
  }
  return Array.from(map.values());
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

export interface ActivityRow {
  id: string;
  program_id: string;
  program_name: string;
  /** the program's duration (number of plan months) */
  program_duration_months: number;
  month_no: number;
  month_start: string;
  month_end: string;
  title: string;
  description: string | null;
  work_area_id: string | null;
  work_area_name: string | null;
  target: string | null;
  due_date: string | null;
  effective_due: string;
  status: string;
  progress: number;
  notes: string | null;
  sort_order: number;
  is_overdue: boolean;
  is_current_month: boolean;
  tasks_created: number;
  tag_rows: number;
  created_at: string;
  updated_at: string;
  tags: TagGroup[];
  /** some tags point to people or teams outside the user's access */
  has_hidden_tags: boolean;
}

export const OPEN_ACTIVITY_SQL = "a.status IN ('not_started','in_progress')";

const ACTIVITY_FROM = `FROM program_plan_activities a
  JOIN program_plans pp ON pp.program_id = a.program_id
  JOIN programs p ON p.id = a.program_id
  LEFT JOIN work_areas w ON w.id = a.work_area_id
  CROSS JOIN LATERAL (SELECT (pp.start_month + make_interval(months => a.month_no - 1))::date AS ms) m
  CROSS JOIN LATERAL (SELECT (m.ms + interval '1 month')::date - 1 AS me) me
  CROSS JOIN LATERAL (SELECT COALESCE(a.due_date, me.me) AS due) d`;

const ACTIVITY_COLUMNS = `a.id, a.program_id, p.name AS program_name, p.duration_months AS program_duration_months, a.month_no, m.ms AS month_start, me.me AS month_end,
  a.title, a.description, a.work_area_id, w.name AS work_area_name, a.target, a.due_date, d.due AS effective_due,
  a.status, a.progress, a.notes, a.sort_order,
  (${OPEN_ACTIVITY_SQL} AND d.due < current_date) AS is_overdue,
  (current_date BETWEEN m.ms AND me.me) AS is_current_month,
  (SELECT count(*) FROM tasks tk WHERE tk.plan_activity_id = a.id) AS tasks_created,
  (SELECT count(*) FROM program_plan_assignees t WHERE t.activity_id = a.id) AS tag_rows,
  a.created_at, a.updated_at`;

export interface ActivityFilters {
  programId?: string | null;
  /** tagged directly, or through the volunteer's chapter / sub-chapter */
  volunteerId?: string | null;
  /** tagged to the chapter, one of its sub-chapters or one of its (visible) volunteers */
  chapterId?: string | null;
  /** tagged to the sub-chapter, its parent chapter as a whole, or one of its (visible) volunteers */
  subChapterId?: string | null;
  /** only activities with at least one tag inside the user's scope */
  taggedInScope?: boolean;
  /** effective due date (due date, or the month end) range */
  dueFrom?: string | null;
  dueTo?: string | null;
  openOnly?: boolean;
  /** open and due this month, or overdue */
  attention?: boolean;
  id?: string;
  limit?: number;
}

/**
 * Plan activities with the tags the user may see. Programs (and their plans) are organisation-wide, so
 * activity titles are visible to every signed-in user; tagged volunteers are always limited to the user's scope.
 */
export async function listActivities(user: SessionUser, f: ActivityFilters = {}): Promise<ActivityRow[]> {
  const b = new SqlBuilder();
  const tagVisible = () => planTagScopeSql(user, b.p.bind(b));
  if (f.id) b.where(`a.id = ${b.p(f.id)}`);
  if (f.programId) b.where(`a.program_id = ${b.p(f.programId)}`);
  if (f.volunteerId) {
    const v = b.p(f.volunteerId);
    b.where(`EXISTS (SELECT 1 FROM program_plan_assignees t JOIN volunteers vv ON vv.id = ${v}
                      WHERE t.activity_id = a.id
                        AND (t.volunteer_id = vv.id OR t.chapter_id = vv.chapter_id OR t.sub_chapter_id = vv.sub_chapter_id))`);
  }
  if (f.chapterId) {
    const c = b.p(f.chapterId);
    b.where(`EXISTS (SELECT 1 ${TAG_FROM} WHERE t.activity_id = a.id
                        AND (t.chapter_id = ${c} OR ts.chapter_id = ${c} OR tv.chapter_id = ${c}) AND ${tagVisible()})`);
  }
  if (f.subChapterId) {
    const s = b.p(f.subChapterId);
    b.where(`EXISTS (SELECT 1 ${TAG_FROM} WHERE t.activity_id = a.id
                        AND (t.sub_chapter_id = ${s} OR tv.sub_chapter_id = ${s}
                             OR t.chapter_id = (SELECT chapter_id FROM sub_chapters WHERE id = ${s}))
                        AND ${tagVisible()})`);
  }
  if (f.taggedInScope) b.where(`EXISTS (SELECT 1 ${TAG_FROM} WHERE t.activity_id = a.id AND ${tagVisible()})`);
  if (f.dueFrom) b.where(`d.due >= ${b.p(f.dueFrom)}`);
  if (f.dueTo) b.where(`d.due <= ${b.p(f.dueTo)}`);
  if (f.openOnly) b.where(OPEN_ACTIVITY_SQL);
  if (f.attention) {
    b.where(OPEN_ACTIVITY_SQL);
    b.where("(d.due < current_date OR date_trunc('month', d.due) = date_trunc('month', current_date))");
  }
  // archived programs only show their plan on the program itself
  if (!f.programId && !f.id) b.where("NOT p.is_archived");
  const rows = await query<Omit<ActivityRow, "tags" | "has_hidden_tags">>(
    `SELECT ${ACTIVITY_COLUMNS} ${ACTIVITY_FROM} ${b.whereSql()}
      ORDER BY ${f.programId ? "a.month_no, a.sort_order, d.due, a.title" : "d.due, p.name, a.title"}
      LIMIT ${Math.min(f.limit ?? 1000, 2000)}`,
    b.params,
  );
  if (!rows.length) return [];
  const tags = await listTags(user, { activityIds: rows.map((r) => r.id) });
  const byActivity = new Map<string, TagRow[]>();
  for (const t of tags) {
    if (!byActivity.has(t.activity_id!)) byActivity.set(t.activity_id!, []);
    byActivity.get(t.activity_id!)!.push(t);
  }
  return rows.map((r) => {
    const mine = byActivity.get(r.id) ?? [];
    return { ...r, tags: groupTags(mine), has_hidden_tags: r.tag_rows > mine.length };
  });
}

export async function getActivity(user: SessionUser, id: string): Promise<ActivityRow | null> {
  return (await listActivities(user, { id }))[0] ?? null;
}

/** Overall progress: average progress of the activities that are not skipped. */
export function planProgress(rows: { status: string; progress: number }[]): { pct: number; total: number; completed: number; overdue: number } {
  const counted = rows.filter((r) => r.status !== "skipped");
  const pct = counted.length ? Math.round(counted.reduce((s, r) => s + (r.status === "completed" ? 100 : r.progress), 0) / counted.length) : 0;
  return {
    pct,
    total: rows.length,
    completed: rows.filter((r) => r.status === "completed").length,
    overdue: rows.filter((r) => (r as { is_overdue?: boolean }).is_overdue).length,
  };
}

/** Per-program plan progress (for program lists, exports and reports). */
export async function planSummaries(programIds?: string[]): Promise<Map<string, { activities: number; completed: number; overdue: number; pct: number }>> {
  const b = new SqlBuilder();
  if (programIds) b.where(`a.program_id = ANY(${b.p(programIds)}::uuid[])`);
  const rows = await query<{ program_id: string; activities: number; completed: number; overdue: number; pct: number | null }>(
    `SELECT a.program_id, count(*) AS activities,
            count(*) FILTER (WHERE a.status = 'completed') AS completed,
            count(*) FILTER (WHERE ${OPEN_ACTIVITY_SQL} AND d.due < current_date) AS overdue,
            round(avg(CASE WHEN a.status = 'completed' THEN 100 ELSE a.progress END) FILTER (WHERE a.status <> 'skipped'))::int AS pct
       ${ACTIVITY_FROM} ${b.whereSql()} GROUP BY a.program_id`,
    b.params,
  );
  return new Map(rows.map((r) => [r.program_id, { activities: r.activities, completed: r.completed, overdue: r.overdue, pct: r.pct ?? 0 }]));
}

/** The raw activity row with its plan and program (no scope filtering – for API checks). */
export interface ActivityRecord {
  id: string;
  program_id: string;
  program_name: string;
  program_archived: boolean;
  start_month: string;
  duration_months: number;
  month_no: number;
  title: string;
  description: string | null;
  work_area_id: string | null;
  target: string | null;
  due_date: string | null;
  status: string;
  progress: number;
  notes: string | null;
}

export async function getActivityRecord(id: string, client?: Queryable): Promise<ActivityRecord | null> {
  return queryOne<ActivityRecord>(
    `SELECT a.id, a.program_id, p.name AS program_name, p.is_archived AS program_archived, pp.start_month, p.duration_months,
            a.month_no, a.title, a.description, a.work_area_id, a.target, a.due_date, a.status, a.progress, a.notes
       FROM program_plan_activities a JOIN program_plans pp ON pp.program_id = a.program_id JOIN programs p ON p.id = a.program_id
      WHERE a.id = $1`,
    [id],
    client,
  );
}

/** Validates the activity's work area (one of the program's areas; active unless unchanged) and due date (inside its month). */
export async function checkActivityValues(
  client: Queryable,
  v: { programId: string; startMonth: string; durationMonths: number; monthNo: number; workAreaId: string | null; dueDate: string | null; previousWorkAreaId?: string | null },
): Promise<void> {
  if (v.monthNo > v.durationMonths) {
    throw new ApiError(
      422,
      `This program runs ${v.durationMonths} months, so its plan has months 1–${v.durationMonths} (${monthLabel(v.startMonth)} – ${monthLabel(planMonthStart(v.startMonth, v.durationMonths))}).`,
      { month_no: `Choose month 1–${v.durationMonths}` },
    );
  }
  if (v.workAreaId) {
    const wa = await queryOne<{ is_active: boolean; name: string }>(
      "SELECT w.is_active, w.name FROM program_work_areas pw JOIN work_areas w ON w.id = pw.work_area_id WHERE pw.program_id = $1 AND pw.work_area_id = $2",
      [v.programId, v.workAreaId],
      client,
    );
    if (!wa) throw new ApiError(422, "Choose one of the program's work areas.", { work_area_id: "Not selected for this program" });
    if (!wa.is_active && v.workAreaId !== v.previousWorkAreaId) throw new ApiError(422, `${wa.name} has been deactivated and cannot be newly selected.`, { work_area_id: "Deactivated" });
  }
  if (v.dueDate) {
    const start = planMonthStart(v.startMonth, v.monthNo);
    const end = monthEnd(start);
    if (v.dueDate < start || v.dueDate > end) {
      throw new ApiError(422, `The due date must be within plan month ${v.monthNo} (${monthLabel(start)}).`, { due_date: `Between ${start} and ${end}` });
    }
  }
}

// ---------------------------------------------------------------------------
// Permissions that need the database
// ---------------------------------------------------------------------------

/**
 * True when the program is linked (active link) to a unit the lead manages:
 * chapter leads – any link in their chapter(s); sub-chapter leads – a link to their sub-chapter or a
 * main-chapter-level link of its parent chapter. Administrators always; viewers never.
 */
export async function hasProgramAccess(user: SessionUser, programId: string): Promise<boolean> {
  if (isGlobal(user)) return true;
  if (!canWrite(user)) return false;
  if (user.role === "chapter_lead") {
    if (!user.chapterIds.length) return false;
    return !!(await queryOne(
      "SELECT 1 FROM program_associations WHERE program_id = $1 AND is_active AND chapter_id = ANY($2::uuid[])",
      [programId, user.chapterIds],
    ));
  }
  if (user.role === "sub_chapter_lead") {
    if (!user.subChapterIds.length) return false;
    const parents = Array.from(new Set(Object.values(user.subChapterParents)));
    return !!(await queryOne(
      `SELECT 1 FROM program_associations WHERE program_id = $1 AND is_active
          AND (sub_chapter_id = ANY($2::uuid[]) OR (sub_chapter_id IS NULL AND chapter_id = ANY($3::uuid[])))`,
      [programId, user.subChapterIds, parents],
    ));
  }
  return false;
}

export interface PlanAccess {
  /** set up / change / delete the plan itself */
  managePlan: boolean;
  /** add activities and edit every field */
  editActivities: boolean;
  /** tag people / teams within the user's own units */
  tag: boolean;
  /** sub-chapter lead: status / progress / notes only, on activities tagged to their sub-chapter */
  progressOnly: boolean;
}

export async function planAccess(user: SessionUser, programId: string): Promise<PlanAccess> {
  const global = isGlobal(user);
  const access = global ? true : await hasProgramAccess(user, programId);
  return {
    managePlan: global,
    editActivities: global || (user.role === "chapter_lead" && access),
    tag: access,
    progressOnly: !global && user.role === "sub_chapter_lead" && access,
  };
}

/** Sub-chapter leads: the activity is tagged to one of their sub-chapters or to a volunteer in one. */
export async function activityTouchesUserSubs(user: SessionUser, activityId: string, client?: Queryable): Promise<boolean> {
  if (!user.subChapterIds.length) return false;
  return !!(await queryOne(
    `SELECT 1 FROM program_plan_assignees t LEFT JOIN volunteers tv ON tv.id = t.volunteer_id
      WHERE t.activity_id = $1 AND (t.sub_chapter_id = ANY($2::uuid[]) OR tv.sub_chapter_id = ANY($2::uuid[]))`,
    [activityId, user.subChapterIds],
    client,
  ));
}

/** Chapter leads may delete an activity only when every tag on it is inside their chapter(s). */
export async function activityHasTagsOutside(user: SessionUser, activityId: string): Promise<boolean> {
  if (isGlobal(user)) return false;
  return !!(await queryOne(
    `SELECT 1 FROM program_plan_assignees t
       LEFT JOIN volunteers tv ON tv.id = t.volunteer_id LEFT JOIN sub_chapters ts ON ts.id = t.sub_chapter_id
      WHERE t.activity_id = $1 AND NOT (COALESCE(t.chapter_id, ts.chapter_id, tv.chapter_id) = ANY($2::uuid[]))`,
    [activityId, user.chapterIds],
  ));
}

// ---------------------------------------------------------------------------
// Tag picker options (only what the user may tag)
// ---------------------------------------------------------------------------

export interface TaggableOptions {
  chapters: { id: string; name: string }[];
  subChapters: { id: string; name: string; chapter_id: string; chapter_name: string }[];
  people: { id: string; name: string; code: string; unit: string; chapter_id: string; sub_chapter_id: string | null; roles: string | null }[];
}

/** Active volunteers, leads and units the user may tag. Never includes anyone outside the user's scope. */
export async function taggableOptions(user: SessionUser): Promise<TaggableOptions> {
  if (!canWrite(user)) return { chapters: [], subChapters: [], people: [] };
  const b = new SqlBuilder();
  b.where("v.status = 'active'");
  b.where("c.is_active");
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  const people = (
    await query<TaggableOptions["people"][number]>(
      `SELECT v.id, v.full_name AS name, v.volunteer_code AS code, c.name || COALESCE(' / ' || s.name, '') AS unit,
              v.chapter_id, v.sub_chapter_id, ${ACTIVE_ROLES_SQL("v.id")} AS roles
         FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
         ${b.whereSql()} ORDER BY v.full_name LIMIT 3000`,
      b.params,
    )
  ).filter((p) => canTagUnit(user, p.chapter_id, p.sub_chapter_id));
  const chapters = (await query<{ id: string; name: string }>("SELECT id, name FROM chapters WHERE is_active ORDER BY sort_order, name")).filter((c) =>
    canTagUnit(user, c.id, null),
  );
  const subChapters = (
    await query<TaggableOptions["subChapters"][number]>(
      "SELECT s.id, s.name, s.chapter_id, c.name AS chapter_name FROM sub_chapters s JOIN chapters c ON c.id = s.chapter_id WHERE s.is_active AND c.is_active ORDER BY c.sort_order, c.name, s.name",
    )
  ).filter((s) => canTagUnit(user, s.chapter_id, s.id));
  return { chapters, subChapters, people };
}

/**
 * Splits visible tags into the ones this user may change (picker value) and the ones shown read-only
 * (outside the user's units). Labels are passed for selected tags that are no longer pickable (inactive).
 */
export function tagEditorProps(user: SessionUser, groups: TagGroup[]) {
  const editable = groups.filter((g) => canWrite(user) && canTagUnit(user, g.chapter_id, g.sub_chapter_id));
  const readOnly = groups.filter((g) => !editable.includes(g));
  return {
    initialTags: editable.map((g) => ({ kind: g.kind, id: g.id, work_area_ids: g.work_areas.map((w) => w.id) })),
    readOnlyTags: readOnly.map((g) => ({ kind: g.kind, id: g.id, name: g.name, unit: g.unit, roles: g.roles, active: g.active, work_areas: g.work_areas })),
    initialLabels: Object.fromEntries(
      editable.map((g) => [`${g.kind}:${g.id}`, { name: g.active ? g.name : `${g.name} (inactive)`, detail: g.code ? `${g.code} · ${g.unit}` : g.unit, role: g.roles }]),
    ),
  };
}

// ---------------------------------------------------------------------------
// Saving tags
// ---------------------------------------------------------------------------

export interface TagInput {
  kind: TagKind;
  id: string;
  work_area_ids: string[];
}

interface Target {
  kind: TagKind;
  id: string;
  name: string;
  chapter_id: string;
  sub_chapter_id: string | null;
  active: boolean;
}

async function loadTargets(client: PoolClient, items: { kind: TagKind; id: string }[]): Promise<Map<string, Target>> {
  const ids = (k: TagKind) => Array.from(new Set(items.filter((i) => i.kind === k).map((i) => i.id)));
  const map = new Map<string, Target>();
  const vol = ids("volunteer");
  if (vol.length) {
    const { rows } = await client.query<{ id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null; status: string; c_active: boolean; s_active: boolean | null }>(
      `SELECT v.id, v.full_name, v.chapter_id, v.sub_chapter_id, v.status, c.is_active AS c_active, s.is_active AS s_active
         FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
        WHERE v.id = ANY($1::uuid[])`,
      [vol],
    );
    for (const r of rows) {
      map.set(`volunteer:${r.id}`, { kind: "volunteer", id: r.id, name: r.full_name, chapter_id: r.chapter_id, sub_chapter_id: r.sub_chapter_id, active: r.status === "active" && r.c_active && r.s_active !== false });
    }
  }
  const chap = ids("chapter");
  if (chap.length) {
    const { rows } = await client.query<{ id: string; name: string; is_active: boolean }>("SELECT id, name, is_active FROM chapters WHERE id = ANY($1::uuid[])", [chap]);
    for (const r of rows) map.set(`chapter:${r.id}`, { kind: "chapter", id: r.id, name: `${r.name} (whole affiliation)`, chapter_id: r.id, sub_chapter_id: null, active: r.is_active });
  }
  const subs = ids("sub_chapter");
  if (subs.length) {
    const { rows } = await client.query<{ id: string; name: string; chapter_id: string; is_active: boolean; c_active: boolean }>(
      "SELECT s.id, s.name, s.chapter_id, s.is_active, c.is_active AS c_active FROM sub_chapters s JOIN chapters c ON c.id = s.chapter_id WHERE s.id = ANY($1::uuid[])",
      [subs],
    );
    for (const r of rows) map.set(`sub_chapter:${r.id}`, { kind: "sub_chapter", id: r.id, name: `${r.name} (whole team)`, chapter_id: r.chapter_id, sub_chapter_id: r.id, active: r.is_active && r.c_active });
  }
  return map;
}

const COL: Record<TagKind, string> = { volunteer: "volunteer_id", chapter: "chapter_id", sub_chapter: "sub_chapter_id" };

/**
 * Makes the tags of one activity (or of the program itself when activityId is null) match `desired`,
 * but only for people / teams the user may tag: tags outside the user's units are never touched.
 * New tags must be active, inside the user's units, and use the program's selected (active) work areas.
 * Every added / removed person or team gets its own audit entry. Run inside transaction().
 */
export async function syncTags(
  client: PoolClient,
  user: SessionUser,
  opts: { programId: string; programName: string; activityId: string | null; activityTitle?: string; desired: TagInput[] },
): Promise<{ added: number; removed: number }> {
  const { programId, activityId } = opts;
  const programAreas = new Map(
    (
      await client.query<{ id: string; is_active: boolean }>(
        "SELECT w.id, w.is_active FROM program_work_areas pw JOIN work_areas w ON w.id = pw.work_area_id WHERE pw.program_id = $1",
        [programId],
      )
    ).rows.map((r) => [r.id, r.is_active]),
  );

  const existing = (
    await client.query<{ id: string; volunteer_id: string | null; chapter_id: string | null; sub_chapter_id: string | null; work_area_id: string | null }>(
      `SELECT id, volunteer_id, chapter_id, sub_chapter_id, work_area_id FROM program_plan_assignees
        WHERE program_id = $1 AND activity_id IS NOT DISTINCT FROM $2::uuid FOR UPDATE`,
      [programId, activityId],
    )
  ).rows.map((r) => {
    const kind: TagKind = r.volunteer_id ? "volunteer" : r.chapter_id ? "chapter" : "sub_chapter";
    const id = (r.volunteer_id ?? r.chapter_id ?? r.sub_chapter_id)!;
    return { rowId: r.id, kind, id, wa: r.work_area_id, key: `${kind}:${id}:${r.work_area_id ?? ""}` };
  });

  // de-duplicate the request
  const wanted = new Map<string, { kind: TagKind; id: string; wa: string | null }>();
  for (const d of opts.desired) {
    const areas = Array.from(new Set(d.work_area_ids));
    if (!areas.length) wanted.set(`${d.kind}:${d.id}:`, { kind: d.kind, id: d.id, wa: null });
    for (const wa of areas) wanted.set(`${d.kind}:${d.id}:${wa}`, { kind: d.kind, id: d.id, wa });
  }

  const targets = await loadTargets(client, [...existing, ...wanted.values()]);
  const existingKeys = new Set(existing.map((e) => e.key));
  const before = new Set(existing.map((e) => `${e.kind}:${e.id}`));
  const after = new Set(Array.from(wanted.values(), (w) => `${w.kind}:${w.id}`));
  const label = opts.activityTitle ? `activity "${opts.activityTitle}" of ${opts.programName}` : `the ${opts.programName} program team`;

  // removals: only tags the user may manage (tags outside the user's units stay as they are)
  const toDelete: string[] = [];
  const touched = new Set<string>();
  for (const e of existing) {
    if (wanted.has(e.key)) continue;
    const t = targets.get(`${e.kind}:${e.id}`);
    if (!t || !canTagUnit(user, t.chapter_id, t.sub_chapter_id)) {
      after.add(`${e.kind}:${e.id}`); // kept
      continue;
    }
    toDelete.push(e.rowId);
    touched.add(`${e.kind}:${e.id}`);
  }

  // additions
  const toInsert: { kind: TagKind; id: string; wa: string | null }[] = [];
  for (const [key, w] of wanted) {
    if (existingKeys.has(key)) continue;
    const t = targets.get(`${w.kind}:${w.id}`);
    if (!t) throw new ApiError(422, "One of the selected people or teams no longer exists.", { tags: "Not found" });
    if (!canTagUnit(user, t.chapter_id, t.sub_chapter_id)) throw forbidden(`You can only tag people and teams within your own affiliation or chapter (${t.name}).`);
    if (!t.active && !before.has(`${w.kind}:${w.id}`)) throw new ApiError(422, `${t.name} is inactive and cannot be tagged.`, { tags: "Inactive" });
    if (w.wa) {
      if (!programAreas.has(w.wa)) throw new ApiError(422, `Work areas for ${t.name} must be among the program's selected work areas.`, { tags: "Work area not selected for this program" });
      if (!programAreas.get(w.wa)) throw new ApiError(422, `A work area chosen for ${t.name} has been deactivated and cannot be newly assigned.`, { tags: "Inactive work area" });
    }
    toInsert.push(w);
    touched.add(`${w.kind}:${w.id}`);
  }

  if (toDelete.length) await client.query("DELETE FROM program_plan_assignees WHERE id = ANY($1::uuid[])", [toDelete]);
  for (const w of toInsert) {
    await client.query(
      `INSERT INTO program_plan_assignees(program_id, activity_id, ${COL[w.kind]}, work_area_id, created_by) VALUES ($1,$2,$3,$4,$5)`,
      [programId, activityId, w.id, w.wa, user.id],
    );
  }

  // one audit entry per person / team: tagged, removed, or work areas changed
  for (const key of touched) {
    const t = targets.get(key)!;
    const [action, summary] = !before.has(key)
      ? ["tag", `Tagged ${t.name} on ${label}`]
      : !after.has(key)
        ? ["untag", `Removed ${t.name} from ${label}`]
        : ["update", `Changed ${t.name}'s work areas on ${label}`];
    await audit(user, { action, entityType: "program_plan", entityId: programId, chapterId: t.chapter_id, subChapterId: t.sub_chapter_id, summary }, client);
  }
  return { added: toInsert.length, removed: toDelete.length };
}
