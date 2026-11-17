import crypto from "node:crypto";
import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { userCreateSchema } from "@/lib/validation";
import { canManageUsers } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth";
import { saveScopes, validateRoleAndScopes } from "@/lib/data/users";

export const POST = route(async ({ req, user }) => {
  if (!canManageUsers(user)) throw forbidden();
  const d = await parseJson(req, userCreateSchema);
  if (d.role === "super_admin" && user.role !== "super_admin") throw forbidden("Only a Super Admin can create another Super Admin.");
  const problem = validateRoleAndScopes(d.role, d.chapter_ids, d.sub_chapter_ids);
  if (problem) throw new ApiError(422, problem);
  const exists = await queryOne("SELECT 1 FROM users WHERE lower(email) = lower($1)", [d.email]);
  if (exists) throw new ApiError(409, "A user with this email already exists.", { email: "Already in use" });
  const tempPassword = crypto.randomBytes(9).toString("base64url") + "A1";
  const hash = await hashPassword(tempPassword);
  const id = await transaction(async (client) => {
    const row = await queryOne<{ id: string }>(
      "INSERT INTO users(email, name, password_hash, role, must_change_password) VALUES ($1,$2,$3,$4,true) RETURNING id",
      [d.email, d.name, hash, d.role],
      client,
    );
    await saveScopes(client, row!.id, d.role, d.chapter_ids, d.sub_chapter_ids);
    await audit(user, { action: "create", entityType: "user", entityId: row!.id, summary: `Created user ${d.email} (${d.role})` }, client);
    return row!.id;
  });
  return { id, tempPassword };
});
