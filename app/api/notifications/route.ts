import { route } from "@/lib/api";
import { query, SqlBuilder } from "@/lib/db";
import { scopeSql } from "@/lib/permissions";
import { listActivities } from "@/lib/data/program-plans";
import { monthLabel } from "@/lib/constants";

export const GET = route(async ({ user }) => {
  const b = new SqlBuilder();
  b.where("t.status IN ('todo','in_progress','blocked')");
  b.where("t.due_date IS NOT NULL AND t.due_date <= current_date + 7");
  b.where(scopeSql(user, "t.chapter_id", "t.sub_chapter_id", b.p.bind(b)));
  const rows = await query<{ id: string; title: string; due_date: string; overdue: boolean; unit: string }>(
    `SELECT t.id, t.title, t.due_date, t.due_date < current_date AS overdue, c.name || COALESCE(' / ' || s.name, '') AS unit
       FROM tasks t JOIN chapters c ON c.id = t.chapter_id LEFT JOIN sub_chapters s ON s.id = t.sub_chapter_id
       ${b.whereSql()} ORDER BY t.due_date LIMIT 50`,
    b.params,
  );
  const tasks = rows.map((r) => ({
    id: r.id,
    title: r.title,
    detail: `${r.unit} · due ${r.due_date}`,
    href: `/tasks/${r.id}`,
    tone: r.overdue ? "overdue" : "due",
    kind: "task",
  }));

  // Program plan activities tagged to people / teams in the user's scope: overdue, or open and due this month.
  const activities = (await listActivities(user, { attention: true, taggedInScope: true, limit: 50 })).map((a) => ({
    id: `plan-${a.id}`,
    title: a.title,
    detail: `${a.program_name} plan · ${a.due_date ? `due ${a.due_date}` : `during ${monthLabel(a.month_start)}`}${a.tags.length ? ` · ${a.tags.slice(0, 2).map((t) => t.name).join(", ")}${a.tags.length > 2 ? "…" : ""}` : ""}`,
    href: `/programs/${a.program_id}?tab=plan#activity-${a.id}`,
    tone: a.is_overdue ? "overdue" : "due",
    kind: "plan",
  }));

  const items = [...tasks, ...activities].sort((x, y) => (x.tone === y.tone ? 0 : x.tone === "overdue" ? -1 : 1));
  return { items: items.slice(0, 60) };
});
