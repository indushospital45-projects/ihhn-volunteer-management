import "server-only";
import { query, type Queryable } from "./db";
import type { SessionUser } from "./permissions";

export interface AuditEntry {
  action: "create" | "update" | "deactivate" | "reactivate" | "delete" | "assign" | "end" | "import" | "login" | "password" | string;
  entityType: string;
  entityId?: string | null;
  chapterId?: string | null;
  subChapterId?: string | null;
  summary: string;
  changes?: Record<string, unknown> | null;
}

export async function audit(user: SessionUser, entry: AuditEntry, client?: Queryable): Promise<void> {
  await query(
    `INSERT INTO audit_logs(user_id, user_email, action, entity_type, entity_id, chapter_id, sub_chapter_id, summary, changes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      user.id,
      user.email,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.chapterId ?? null,
      entry.subChapterId ?? null,
      entry.summary.slice(0, 500),
      entry.changes ? JSON.stringify(entry.changes) : null,
    ],
    client,
  );
}

/** Returns {field: {from, to}} for fields that changed. */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, { from: unknown; to: unknown }> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    if (key === "updated_at" || key === "created_at") continue;
    const a = before[key] ?? null;
    const b = after[key] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) out[key] = { from: key === "date_of_birth" ? "(hidden)" : a, to: key === "date_of_birth" ? "(changed)" : b };
  }
  return out;
}
