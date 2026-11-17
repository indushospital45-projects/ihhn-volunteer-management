import "server-only";
import { query, queryOne, SqlBuilder } from "../db";
import { scopeSql, type SessionUser } from "../permissions";

export interface TaskFilters {
  q?: string | null;
  chapterId?: string | null;
  subChapterId?: string | null;
  assigneeId?: string | null;
  priority?: string | null;
  /** a task status, or 'open' | 'overdue' | 'unassigned' */
  status?: string | null;
  programId?: string | null;
  dueFrom?: string | null;
  dueTo?: string | null;
}

export const OPEN_SQL = "t.status IN ('todo','in_progress','blocked')";
export const OVERDUE_SQL = `(${OPEN_SQL} AND t.due_date < current_date)`;

/** Expects aliases t (tasks) and c (chapters). */
export function applyTaskFilters(b: SqlBuilder, user: SessionUser, f: TaskFilters) {
  b.where(scopeSql(user, "t.chapter_id", "t.sub_chapter_id", b.p.bind(b)));
  if (f.q) {
    const like = b.p(`%${f.q.trim()}%`);
    b.where(`(t.title ILIKE ${like} OR t.description ILIKE ${like})`);
  }
  if (f.chapterId) b.where(`t.chapter_id = ${b.p(f.chapterId)}`);
  if (f.subChapterId) b.where(`t.sub_chapter_id = ${b.p(f.subChapterId)}`);
  if (f.programId) b.where(`t.program_id = ${b.p(f.programId)}`);
  if (f.priority) b.where(`t.priority = ${b.p(f.priority)}`);
  if (f.assigneeId) b.where(`EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.volunteer_id = ${b.p(f.assigneeId)})`);
  if (f.status === "open") b.where(OPEN_SQL);
  else if (f.status === "overdue") b.where(OVERDUE_SQL);
  else if (f.status === "unassigned") b.where(`${OPEN_SQL} AND NOT EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id)`);
  else if (f.status) b.where(`t.status = ${b.p(f.status)}`);
  if (f.dueFrom) b.where(`t.due_date >= ${b.p(f.dueFrom)}`);
  if (f.dueTo) b.where(`t.due_date <= ${b.p(f.dueTo)}`);
}

export interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  program_id: string | null;
  program_name: string | null;
  priority: string;
  status: string;
  progress: number;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  is_overdue: boolean;
  assignees: string | null;
  assigned_by_name: string | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS = `
  t.id, t.title, t.description, t.chapter_id, c.name AS chapter_name, t.sub_chapter_id, s.name AS sub_chapter_name,
  t.program_id, p.name AS program_name, t.priority, t.status, t.progress,
  t.start_date, t.due_date, t.completed_at, ${OVERDUE_SQL} AS is_overdue,
  (SELECT string_agg(v.full_name, ', ' ORDER BY v.full_name) FROM task_assignees ta JOIN volunteers v ON v.id = ta.volunteer_id
    WHERE ta.task_id = t.id) AS assignees,
  ab.name AS assigned_by_name, t.created_at, t.updated_at`;

const FROM = `FROM tasks t
  JOIN chapters c ON c.id = t.chapter_id
  LEFT JOIN sub_chapters s ON s.id = t.sub_chapter_id
  LEFT JOIN programs p ON p.id = t.program_id
  LEFT JOIN users ab ON ab.id = t.assigned_by`;

const SORTS: Record<string, string> = {
  due: "t.due_date ASC NULLS LAST, t.created_at DESC",
  priority: "CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.due_date ASC NULLS LAST",
  updated: "t.updated_at DESC",
  title: "t.title ASC",
};

export async function listTasks(
  user: SessionUser,
  f: TaskFilters,
  opts: { sort?: string; page?: number; pageSize?: number } = {},
): Promise<{ rows: TaskRow[]; total: number; page: number; pageSize: number }> {
  const b = new SqlBuilder();
  applyTaskFilters(b, user, f);
  const pageSize = Math.min(Math.max(opts.pageSize || 25, 5), 200);
  const total = (await queryOne<{ n: number }>(`SELECT count(*) AS n ${FROM} ${b.whereSql()}`, b.params))?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(opts.page || 1, 1), pages);
  const order = SORTS[opts.sort || "due"] || SORTS.due;
  const rows = await query<TaskRow>(
    `SELECT ${COLUMNS} ${FROM} ${b.whereSql()} ORDER BY ${order}, t.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    b.params,
  );
  return { rows, total, page, pageSize };
}

export async function exportTasks(user: SessionUser, f: TaskFilters): Promise<TaskRow[]> {
  const b = new SqlBuilder();
  applyTaskFilters(b, user, f);
  return query<TaskRow>(`SELECT ${COLUMNS} ${FROM} ${b.whereSql()} ORDER BY c.sort_order, c.name, t.due_date NULLS LAST LIMIT 20000`, b.params);
}

export interface TaskDetail extends TaskRow {
  assignee_list: { id: string; full_name: string; volunteer_code: string }[];
  created_by_name: string | null;
}

export async function getTask(user: SessionUser, id: string): Promise<TaskDetail | null> {
  const b = new SqlBuilder();
  b.where(`t.id = ${b.p(id)}`);
  b.where(scopeSql(user, "t.chapter_id", "t.sub_chapter_id", b.p.bind(b)));
  return queryOne<TaskDetail>(
    `SELECT ${COLUMNS}, cb.name AS created_by_name,
       COALESCE((SELECT json_agg(json_build_object('id', v.id, 'full_name', v.full_name, 'volunteer_code', v.volunteer_code) ORDER BY v.full_name)
          FROM task_assignees ta JOIN volunteers v ON v.id = ta.volunteer_id WHERE ta.task_id = t.id), '[]'::json) AS assignee_list
     ${FROM} LEFT JOIN users cb ON cb.id = t.created_by ${b.whereSql()}`,
    b.params,
  );
}

export interface TaskUpdateRow {
  id: string;
  kind: string;
  body: string | null;
  meta: Record<string, unknown> | null;
  user_id: string | null;
  user_name: string | null;
  created_at: string;
}

export async function listTaskUpdates(taskId: string): Promise<TaskUpdateRow[]> {
  return query<TaskUpdateRow>(
    `SELECT tu.id, tu.kind, tu.body, tu.meta, tu.user_id, u.name AS user_name, tu.created_at
       FROM task_updates tu LEFT JOIN users u ON u.id = tu.user_id
      WHERE tu.task_id = $1 ORDER BY tu.created_at DESC LIMIT 200`,
    [taskId],
  );
}

/** Report blocks: overdue, unassigned, due in the next 14 days, completion by chapter. */
export async function taskReports(user: SessionUser, f: TaskFilters = {}) {
  const base = (extra: string) => {
    const b = new SqlBuilder();
    applyTaskFilters(b, user, { ...f, status: null });
    b.where(extra);
    return b;
  };
  const ov = base(OVERDUE_SQL);
  const overdue = await query<TaskRow>(`SELECT ${COLUMNS} ${FROM} ${ov.whereSql()} ORDER BY t.due_date LIMIT 100`, ov.params);
  const un = base(`${OPEN_SQL} AND NOT EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id)`);
  const unassigned = await query<TaskRow>(`SELECT ${COLUMNS} ${FROM} ${un.whereSql()} ORDER BY t.due_date NULLS LAST LIMIT 100`, un.params);
  const up = base(`${OPEN_SQL} AND t.due_date BETWEEN current_date AND current_date + 14`);
  const upcoming = await query<TaskRow>(`SELECT ${COLUMNS} ${FROM} ${up.whereSql()} ORDER BY t.due_date LIMIT 100`, up.params);
  const cb = base("TRUE");
  const byChapter = await query<{
    chapter_id: string;
    chapter_name: string;
    total: number;
    completed: number;
    open: number;
    overdue: number;
    cancelled: number;
  }>(
    `SELECT c.id AS chapter_id, c.name AS chapter_name, count(*) AS total,
            count(*) FILTER (WHERE t.status = 'completed') AS completed,
            count(*) FILTER (WHERE ${OPEN_SQL}) AS open,
            count(*) FILTER (WHERE ${OVERDUE_SQL}) AS overdue,
            count(*) FILTER (WHERE t.status = 'cancelled') AS cancelled
       ${FROM} ${cb.whereSql()}
      GROUP BY c.id, c.name ORDER BY c.sort_order, c.name`,
    cb.params,
  );
  return { overdue, unassigned, upcoming, byChapter };
}
