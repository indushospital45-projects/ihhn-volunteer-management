import crypto from "node:crypto";
import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { userPatchSchema } from "@/lib/validation";
import { canManageUsers, type Role } from "@/lib/permissions";
import { query, queryOne, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit } from "@/lib/audit";
import { destroyAllSessionsFor, hashPassword } from "@/lib/auth";
import { saveScopes, validateRoleAndScopes } from "@/lib/data/users";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  if (!canManageUsers(user)) throw forbidden();
  const d = await parseJson(req, userPatchSchema);
  const target = await queryOne<{ email: string; name: string; role: Role; is_active: boolean }>("SELECT email, name, role, is_active FROM users WHERE id = $1", [id]);
  if (!target) throw notFound("User");
  const touchesSuper = target.role === "super_admin" || d.role === "super_admin";
  if (touchesSuper && user.role !== "super_admin") throw forbidden("Only a Super Admin can change a Super Admin account.");
  if (id === user.id && (d.is_active === false || (d.role && d.role !== user.role))) {
    throw new ApiError(409, "You cannot deactivate your own account or change your own role.");
  }
  if (target.role === "super_admin" && ((d.role && d.role !== "super_admin") || d.is_active === false)) {
    const others = await queryOne<{ n: number }>("SELECT count(*) AS n FROM users WHERE role = 'super_admin' AND is_active AND id <> $1", [id]);
    if (!others || others.n === 0) throw new ApiError(409, "At least one active Super Admin must remain.");
  }
  const role = d.role ?? target.role;
  let chapterIds = d.chapter_ids;
  let subIds = d.sub_chapter_ids;
  if (d.role || chapterIds || subIds) {
    if (!chapterIds || !subIds) {
      const cur = await query<{ chapter_id: string | null; sub_chapter_id: string | null }>("SELECT chapter_id, sub_chapter_id FROM user_scopes WHERE user_id = $1", [id]);
      chapterIds = chapterIds ?? cur.filter((c) => c.chapter_id).map((c) => c.chapter_id!);
      subIds = subIds ?? cur.filter((c) => c.sub_chapter_id).map((c) => c.sub_chapter_id!);
    }
    const problem = validateRoleAndScopes(role, chapterIds, subIds);
    if (problem) throw new ApiError(422, problem);
  }
  let tempPassword: string | null = null;
  await transaction(async (client) => {
    if (d.name !== undefined) await query("UPDATE users SET name = $2 WHERE id = $1", [id, d.name], client);
    if (d.role !== undefined) await query("UPDATE users SET role = $2 WHERE id = $1", [id, d.role], client);
    if (d.is_active !== undefined) await query("UPDATE users SET is_active = $2, failed_login_count = 0, locked_until = NULL WHERE id = $1", [id, d.is_active], client);
    if (chapterIds && subIds) await saveScopes(client, id, role, chapterIds, subIds);
    if (d.reset_password) {
      tempPassword = crypto.randomBytes(9).toString("base64url") + "A1";
      await query("UPDATE users SET password_hash = $2, must_change_password = true, failed_login_count = 0, locked_until = NULL WHERE id = $1", [id, await hashPassword(tempPassword)], client);
    }
    const what = [
      d.name !== undefined && "name",
      d.role !== undefined && `role → ${d.role}`,
      d.is_active === false && "deactivated",
      d.is_active === true && "reactivated",
      (d.chapter_ids || d.sub_chapter_ids) && "access scope",
      d.reset_password && "password reset",
    ].filter(Boolean);
    await audit(user, { action: d.is_active === false ? "deactivate" : "update", entityType: "user", entityId: id, summary: `Updated user ${target.email}: ${what.join(", ") || "no changes"}` }, client);
  });
  if (d.is_active === false || d.reset_password || d.role) await destroyAllSessionsFor(id);
  return { ok: true, tempPassword };
});

// Only for accounts that were never used (e.g. created by mistake). Accounts with activity are deactivated instead.
export const DELETE = routeWithId(async ({ user, id }) => {
  if (!canManageUsers(user)) throw forbidden();
  if (id === user.id) throw new ApiError(409, "You cannot delete your own account.");
  const target = await queryOne<{ email: string; role: Role; is_active: boolean }>("SELECT email, role, is_active FROM users WHERE id = $1", [id]);
  if (!target) throw notFound("User");
  if (target.role === "super_admin" && user.role !== "super_admin") throw forbidden("Only a Super Admin can delete a Super Admin account.");
  await transaction(async (client) => {
    if (target.role === "super_admin") {
      // Lock all Super Admin rows so two concurrent deletes cannot remove the last one.
      const { rows } = await client.query<{ id: string; is_active: boolean }>("SELECT id, is_active FROM users WHERE role = 'super_admin' FOR UPDATE");
      if (!rows.some((r) => r.id !== id && r.is_active)) throw new ApiError(409, "At least one active Super Admin must remain.");
    }
    await lockAndCheckDependents(client, "users", id, "user", [
      ["SELECT 1 FROM audit_logs WHERE user_id = $1 AND action NOT IN ('login', 'password')", ["recorded change", "recorded changes"]],
      ["SELECT 1 FROM task_updates WHERE user_id = $1", ["task update", "task updates"]],
    ], "Deactivate the account instead so the history keeps the person's name.");
    await client.query("DELETE FROM users WHERE id = $1", [id]);
    await audit(user, { action: "delete", entityType: "user", entityId: id, summary: `Deleted user ${target.email} (${target.role.replace(/_/g, " ")})` }, client);
  });
  return { ok: true };
});
