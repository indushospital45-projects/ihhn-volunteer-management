import "server-only";
import { query, queryOne, SqlBuilder } from "../db";
import { DEFAULT_AGE_GROUPS, type AgeGroup } from "../constants";
import { summariseAges, type AgeSummary } from "../age";
import {
  chapterScopeSql,
  readsEverything,
  scopeSql,
  subChapterScopeSql,
  type SessionUser,
} from "../permissions";
import { applyVolunteerFilters, type VolunteerFilters } from "./volunteers";
import { applyTaskFilters, OPEN_SQL, OVERDUE_SQL } from "./tasks";

export interface DashboardFilters extends VolunteerFilters {
  taskStatus?: string | null;
}

export async function getAgeGroups(): Promise<AgeGroup[]> {
  const row = await queryOne<{ value: AgeGroup[] }>("SELECT value FROM app_settings WHERE key = 'age_groups'");
  return Array.isArray(row?.value) && row!.value.length ? row!.value : DEFAULT_AGE_GROUPS;
}

const AGE_EXPR = "CASE WHEN v.date_of_birth IS NULL THEN NULL ELSE date_part('year', age(current_date, v.date_of_birth))::int END";

const V_FROM = `FROM volunteers v JOIN chapters c ON c.id = v.chapter_id
  LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id`;
const T_FROM = `FROM tasks t JOIN chapters c ON c.id = t.chapter_id`;

function volunteerBuilder(user: SessionUser, f: DashboardFilters) {
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  return b;
}

function taskBuilder(user: SessionUser, f: DashboardFilters) {
  const b = new SqlBuilder();
  applyTaskFilters(b, user, {
    chapterId: f.chapterId,
    subChapterId: f.subChapterId,
    programId: f.programId,
    status: f.taskStatus,
    dueFrom: f.from,
    dueTo: f.to,
  });
  // Volunteer-level filters narrow tasks to those assigned to matching volunteers.
  if (f.q || f.status || f.designation) {
    const conds: string[] = [];
    if (f.q) conds.push(`av.full_name ILIKE ${b.p(`%${f.q.trim()}%`)}`);
    if (f.status) conds.push(`av.status = ${b.p(f.status)}`);
    if (f.designation) conds.push(`av.designation ILIKE ${b.p(`%${f.designation.trim()}%`)}`);
    b.where(`EXISTS (SELECT 1 FROM task_assignees ta JOIN volunteers av ON av.id = ta.volunteer_id
                     WHERE ta.task_id = t.id AND ${conds.join(" AND ")})`);
  }
  return b;
}

export interface Dashboard {
  kpis: {
    chapters: number;
    subChapters: number;
    volunteers: number;
    active: number;
    inactive: number;
    onLeave: number;
    chapterLeads: number;
    subChapterLeads: number;
    openTasks: number;
    overdueTasks: number;
    completedTasks: number;
    programs: number;
  };
  byChapter: { label: string; value: number }[];
  byProgram: { label: string; value: number }[];
  taskStatus: { label: string; value: number }[];
  chapterActivity: { chapter: string; open: number; overdue: number; completed: number; volunteers: number }[];
  age: AgeSummary;
  recent: { id: number; summary: string; user_email: string | null; created_at: string; entity_type: string }[];
}

export async function getDashboard(user: SessionUser, f: DashboardFilters): Promise<Dashboard> {
  const groups = await getAgeGroups();

  // ---- volunteers
  const vb = volunteerBuilder(user, f);
  const w = vb.whereSql();
  const counts = await queryOne<{ total: number; active: number; inactive: number; on_leave: number }>(
    `SELECT count(*) AS total,
            count(*) FILTER (WHERE v.status = 'active') AS active,
            count(*) FILTER (WHERE v.status = 'inactive') AS inactive,
            count(*) FILTER (WHERE v.status = 'on_leave') AS on_leave
     ${V_FROM} ${w}`,
    vb.params,
  );
  const byChapter = await query<{ label: string; value: number }>(
    `SELECT c.name AS label, count(*) AS value ${V_FROM} ${w} GROUP BY c.name ORDER BY value DESC, label LIMIT 20`,
    vb.params,
  );
  const byProgram = await query<{ label: string; value: number }>(
    `SELECT p.name AS label, count(*) AS value ${V_FROM}
       JOIN volunteer_programs vp ON vp.volunteer_id = v.id JOIN programs p ON p.id = vp.program_id
     ${w} GROUP BY p.name ORDER BY value DESC, label LIMIT 20`,
    vb.params,
  );
  const ageRows = await query<{ age: number | null; n: number }>(
    `SELECT ${AGE_EXPR} AS age, count(*) AS n ${V_FROM} ${w} GROUP BY 1`,
    vb.params,
  );

  // ---- organisation units
  const ub = new SqlBuilder();
  const chapCond = chapterScopeSql(user, "c.id", ub.p.bind(ub));
  const unitConds: string[] = ["c.is_active", chapCond];
  if (f.chapterId) unitConds.push(`c.id = ${ub.p(f.chapterId)}`);
  const subCond = subChapterScopeSql(user, "s.id", "s.chapter_id", ub.p.bind(ub));
  const subFilter = f.subChapterId ? ` AND s.id = ${ub.p(f.subChapterId)}` : "";
  const units = await queryOne<{ chapters: number; sub_chapters: number }>(
    `SELECT (SELECT count(*) FROM chapters c WHERE ${unitConds.join(" AND ")}) AS chapters,
            (SELECT count(*) FROM sub_chapters s JOIN chapters c ON c.id = s.chapter_id
              WHERE s.is_active AND ${subCond} AND ${unitConds.join(" AND ")}${subFilter}) AS sub_chapters`,
    ub.params,
  );

  // ---- leadership
  const lb = new SqlBuilder();
  lb.where("la.status = 'active'");
  lb.where(scopeSql(user, "la.chapter_id", "la.sub_chapter_id", lb.p.bind(lb)));
  if (f.chapterId) lb.where(`la.chapter_id = ${lb.p(f.chapterId)}`);
  if (f.subChapterId) lb.where(`la.sub_chapter_id = ${lb.p(f.subChapterId)}`);
  if (f.q) lb.where(`v.full_name ILIKE ${lb.p(`%${f.q.trim()}%`)}`);
  const leads = await queryOne<{ chapter_leads: number; sub_leads: number }>(
    `SELECT count(DISTINCT la.volunteer_id) FILTER (WHERE la.sub_chapter_id IS NULL) AS chapter_leads,
            count(DISTINCT la.volunteer_id) FILTER (WHERE la.sub_chapter_id IS NOT NULL) AS sub_leads
       FROM leadership_assignments la JOIN chapters c ON c.id = la.chapter_id JOIN volunteers v ON v.id = la.volunteer_id
      ${lb.whereSql()}`,
    lb.params,
  );

  // ---- tasks
  const tb = taskBuilder(user, f);
  const tw = tb.whereSql();
  const tcounts = await queryOne<{ open: number; overdue: number; completed: number }>(
    `SELECT count(*) FILTER (WHERE ${OPEN_SQL}) AS open,
            count(*) FILTER (WHERE ${OVERDUE_SQL}) AS overdue,
            count(*) FILTER (WHERE t.status = 'completed') AS completed
       ${T_FROM} ${tw}`,
    tb.params,
  );
  const statusRows = await query<{ status: string; value: number }>(
    `SELECT CASE WHEN ${OVERDUE_SQL} THEN 'overdue' ELSE t.status END AS status, count(*) AS value
       ${T_FROM} ${tw} GROUP BY 1`,
    tb.params,
  );
  const STATUS_LABEL: Record<string, string> = {
    todo: "To Do",
    in_progress: "In Progress",
    blocked: "Blocked",
    overdue: "Overdue",
    completed: "Completed",
    cancelled: "Cancelled",
  };
  const taskStatus = ["todo", "in_progress", "blocked", "overdue", "completed", "cancelled"]
    .map((s) => ({ label: STATUS_LABEL[s], value: statusRows.find((r) => r.status === s)?.value ?? 0 }))
    .filter((r) => r.value > 0);

  const activityRows = await query<{ chapter: string; open: number; overdue: number; completed: number }>(
    `SELECT c.name AS chapter,
            count(*) FILTER (WHERE ${OPEN_SQL}) AS open,
            count(*) FILTER (WHERE ${OVERDUE_SQL}) AS overdue,
            count(*) FILTER (WHERE t.status = 'completed') AS completed
       ${T_FROM} ${tw} GROUP BY c.name ORDER BY open DESC, chapter LIMIT 25`,
    tb.params,
  );
  const volByChapter = new Map(byChapter.map((r) => [r.label, r.value]));
  const chapterActivity = activityRows.map((r) => ({ ...r, volunteers: volByChapter.get(r.chapter) ?? 0 }));

  // ---- programs supported (active links within the filtered units)
  const pb = new SqlBuilder();
  pb.where("pa.is_active");
  pb.where("NOT p.is_archived");
  pb.where(scopeSql(user, "pa.chapter_id", "pa.sub_chapter_id", pb.p.bind(pb)));
  if (f.chapterId) pb.where(`pa.chapter_id = ${pb.p(f.chapterId)}`);
  if (f.subChapterId) pb.where(`(pa.sub_chapter_id = ${pb.p(f.subChapterId)} OR pa.sub_chapter_id IS NULL)`);
  if (f.programId) pb.where(`pa.program_id = ${pb.p(f.programId)}`);
  const programs = await queryOne<{ n: number }>(
    `SELECT count(DISTINCT pa.program_id) AS n FROM program_associations pa
       JOIN programs p ON p.id = pa.program_id JOIN chapters c ON c.id = pa.chapter_id ${pb.whereSql()}`,
    pb.params,
  );

  const recent = await recentActivity(user, { chapterId: f.chapterId, subChapterId: f.subChapterId, limit: 8 });

  return {
    kpis: {
      chapters: units?.chapters ?? 0,
      subChapters: units?.sub_chapters ?? 0,
      volunteers: counts?.total ?? 0,
      active: counts?.active ?? 0,
      inactive: counts?.inactive ?? 0,
      onLeave: counts?.on_leave ?? 0,
      chapterLeads: leads?.chapter_leads ?? 0,
      subChapterLeads: leads?.sub_leads ?? 0,
      openTasks: tcounts?.open ?? 0,
      overdueTasks: tcounts?.overdue ?? 0,
      completedTasks: tcounts?.completed ?? 0,
      programs: programs?.n ?? 0,
    },
    byChapter,
    byProgram,
    taskStatus,
    chapterActivity,
    age: summariseAges(ageRows, groups),
    recent,
  };
}

export async function recentActivity(
  user: SessionUser,
  opts: { chapterId?: string | null; subChapterId?: string | null; entityType?: string; entityId?: string; limit?: number } = {},
) {
  const b = new SqlBuilder();
  if (!readsEverything(user)) {
    b.where(scopeSql(user, "a.chapter_id", "a.sub_chapter_id", b.p.bind(b)));
  }
  if (opts.chapterId) b.where(`a.chapter_id = ${b.p(opts.chapterId)}`);
  if (opts.subChapterId) b.where(`a.sub_chapter_id = ${b.p(opts.subChapterId)}`);
  if (opts.entityType) b.where(`a.entity_type = ${b.p(opts.entityType)}`);
  if (opts.entityId) b.where(`a.entity_id = ${b.p(opts.entityId)}`);
  b.where("a.action <> 'login'");
  return query<{ id: number; summary: string; user_email: string | null; created_at: string; entity_type: string }>(
    `SELECT a.id, a.summary, a.user_email, a.created_at, a.entity_type FROM audit_logs a ${b.whereSql()}
      ORDER BY a.created_at DESC LIMIT ${Math.min(opts.limit ?? 20, 200)}`,
    b.params,
  );
}

export type AgeLevel = "chapter" | "sub_chapter";

export interface AgeComparisonRow {
  key: string;
  label: string;
  parent: string | null;
  summary: AgeSummary;
}

/** Age summaries grouped by main chapter or sub-chapter. */
export async function ageComparison(user: SessionUser, level: AgeLevel, f: DashboardFilters): Promise<AgeComparisonRow[]> {
  const groups = await getAgeGroups();
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  if (level === "sub_chapter") b.where("v.sub_chapter_id IS NOT NULL");
  const keyExpr = level === "chapter" ? "c.id" : "s.id";
  const labelExpr = level === "chapter" ? "c.name" : "s.name";
  const parentExpr = level === "chapter" ? "NULL" : "c.name";
  const rows = await query<{ key: string; label: string; parent: string | null; age: number | null; n: number }>(
    `SELECT ${keyExpr}::text AS key, ${labelExpr} AS label, ${parentExpr} AS parent, ${AGE_EXPR} AS age, count(*) AS n
       ${V_FROM} ${b.whereSql()} GROUP BY 1, 2, 3, 4 ORDER BY 3 NULLS FIRST, 2`,
    b.params,
  );
  const map = new Map<string, { label: string; parent: string | null; rows: { age: number | null; n: number }[] }>();
  for (const r of rows) {
    if (!map.has(r.key)) map.set(r.key, { label: r.label, parent: r.parent, rows: [] });
    map.get(r.key)!.rows.push({ age: r.age, n: r.n });
  }
  return Array.from(map, ([key, v]) => ({ key, label: v.label, parent: v.parent, summary: summariseAges(v.rows, groups) }));
}

export async function ageSummary(user: SessionUser, f: DashboardFilters): Promise<AgeSummary> {
  const groups = await getAgeGroups();
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  const rows = await query<{ age: number | null; n: number }>(`SELECT ${AGE_EXPR} AS age, count(*) AS n ${V_FROM} ${b.whereSql()} GROUP BY 1`, b.params);
  return summariseAges(rows, groups);
}
