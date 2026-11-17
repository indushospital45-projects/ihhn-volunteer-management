import "server-only";
import { query, type Queryable } from "../db";

/** Assignees must exist, be active/on leave, and belong to the task's unit. Returns an error message or null. */
export async function checkAssignees(
  ids: string[],
  chapterId: string,
  subChapterId: string | null,
  client?: Queryable,
): Promise<string | null> {
  if (!ids.length) return null;
  const rows = await query<{ id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null; status: string }>(
    "SELECT id, full_name, chapter_id, sub_chapter_id, status FROM volunteers WHERE id = ANY($1::uuid[])",
    [ids],
    client,
  );
  if (rows.length !== new Set(ids).size) return "One or more selected volunteers no longer exist.";
  for (const r of rows) {
    if (r.status === "inactive") return `${r.full_name} is inactive and cannot be assigned.`;
    if (r.chapter_id !== chapterId) return `${r.full_name} is not a member of this main chapter.`;
    if (subChapterId && r.sub_chapter_id !== subChapterId) return `${r.full_name} is not a member of this sub-chapter.`;
  }
  return null;
}
