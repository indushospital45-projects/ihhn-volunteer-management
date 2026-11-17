import "server-only";
import type { PoolClient } from "pg";
import { query } from "../db";
import type { Role } from "../permissions";

export function validateRoleAndScopes(role: Role, chapterIds: string[], subIds: string[]): string | null {
  if (role === "chapter_lead") {
    if (!chapterIds.length) return "Select at least one main chapter for a Chapter Lead.";
    if (subIds.length) return "A Chapter Lead is scoped to main chapters only (all their sub-chapters are included).";
  }
  if (role === "sub_chapter_lead") {
    if (!subIds.length) return "Select at least one sub-chapter for a Sub-Chapter Lead.";
    if (chapterIds.length) return "A Sub-Chapter Lead is scoped to sub-chapters only.";
  }
  return null;
}

/** Replaces a user's scopes. Global roles never carry scopes. */
export async function saveScopes(client: PoolClient, userId: string, role: Role, chapterIds: string[], subIds: string[]) {
  await query("DELETE FROM user_scopes WHERE user_id = $1", [userId], client);
  if (role === "super_admin" || role === "global_admin") return;
  const ch = Array.from(new Set(chapterIds));
  const sub = Array.from(new Set(subIds));
  if (ch.length) await query("INSERT INTO user_scopes(user_id, chapter_id) SELECT $1, unnest($2::uuid[])", [userId, ch], client);
  if (sub.length) await query("INSERT INTO user_scopes(user_id, sub_chapter_id) SELECT $1, unnest($2::uuid[])", [userId, sub], client);
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  locked_until: string | null;
  created_at: string;
  chapter_ids: string[];
  sub_chapter_ids: string[];
  scope_label: string | null;
}

export async function listUsers(): Promise<UserRow[]> {
  return query<UserRow>(
    `SELECT u.id, u.email, u.name, u.role, u.is_active, u.must_change_password, u.last_login_at, u.locked_until, u.created_at,
       ARRAY(SELECT chapter_id::text FROM user_scopes WHERE user_id = u.id AND chapter_id IS NOT NULL) AS chapter_ids,
       ARRAY(SELECT sub_chapter_id::text FROM user_scopes WHERE user_id = u.id AND sub_chapter_id IS NOT NULL) AS sub_chapter_ids,
       (SELECT string_agg(COALESCE(c.name, sc.name), ', ' ORDER BY COALESCE(c.name, sc.name))
          FROM user_scopes us LEFT JOIN chapters c ON c.id = us.chapter_id LEFT JOIN sub_chapters sc ON sc.id = us.sub_chapter_id
         WHERE us.user_id = u.id) AS scope_label
     FROM users u ORDER BY u.is_active DESC, u.name`,
  );
}
