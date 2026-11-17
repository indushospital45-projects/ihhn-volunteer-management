import bcrypt from "bcryptjs";
import { route, parseJson, badRequest } from "@/lib/api";
import { changePasswordSchema } from "@/lib/validation";
import { destroyAllSessionsFor, hashPassword, passwordProblems } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(
  async ({ req, user }) => {
    const body = await parseJson(req, changePasswordSchema);
    const row = await queryOne<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!row || !(await bcrypt.compare(body.current_password, row.password_hash))) {
      throw badRequest("Current password is incorrect.", { current_password: "Incorrect password" });
    }
    const problem = passwordProblems(body.new_password);
    if (problem) throw badRequest(problem, { new_password: problem });
    if (body.new_password === body.current_password) throw badRequest("Choose a password different from the current one.");
    await query("UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1", [user.id, await hashPassword(body.new_password)]);
    await destroyAllSessionsFor(user.id, true);
    await audit(user, { action: "password", entityType: "user", entityId: user.id, summary: `${user.email} changed their password` });
    return { ok: true };
  },
  { allowPasswordChange: true },
);
