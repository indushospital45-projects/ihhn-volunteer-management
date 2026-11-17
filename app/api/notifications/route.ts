import { route } from "@/lib/api";
import { query, SqlBuilder } from "@/lib/db";
import { scopeSql } from "@/lib/permissions";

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
  return {
    items: rows.map((r) => ({
      id: r.id,
      title: r.title,
      detail: `${r.unit} · due ${r.due_date}`,
      href: `/tasks/${r.id}`,
      tone: r.overdue ? "overdue" : "due",
    })),
  };
});
