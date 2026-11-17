import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { query, queryOne } from "./db";
import type { Role, SessionUser } from "./permissions";

export const SESSION_COOKIE = "ihhn_session";
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error("SESSION_SECRET is missing or shorter than 32 characters. See .env.example.");
  }
  return s;
}

function ttlHours(): number {
  const n = Number(process.env.SESSION_TTL_HOURS || 12);
  return Number.isFinite(n) && n > 0 ? n : 12;
}

function hashToken(token: string): string {
  return crypto.createHmac("sha256", secret()).update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export function passwordProblems(password: string): string | null {
  if (password.length < 10) return "Password must be at least 10 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include upper-case and lower-case letters and a number.";
  }
  return null;
}

export async function clientMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  is_active: boolean;
  must_change_password: boolean;
  failed_login_count: number;
  locked_until: string | null;
}

let dummy: Promise<string> | null = null;
function dummyHash(): Promise<string> {
  if (!dummy) dummy = bcrypt.hash("timing-equaliser-not-a-real-password", 12);
  return dummy;
}

export type LoginResult = { ok: true; mustChangePassword: boolean } | { ok: false; message: string };

export async function login(email: string, password: string): Promise<LoginResult> {
  const generic = "Invalid email or password.";
  const user = await queryOne<UserRow>("SELECT * FROM users WHERE lower(email) = lower($1)", [email.trim()]);
  if (!user) {
    // Spend comparable time to avoid revealing whether the account exists.
    await bcrypt.compare(password, await dummyHash());
    return { ok: false, message: generic };
  }
  if (!user.is_active) return { ok: false, message: "This account is deactivated. Contact an administrator." };
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return { ok: false, message: `Too many failed attempts. Try again after ${LOCK_MINUTES} minutes.` };
  }
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const failed = user.failed_login_count + 1;
    await query(
      `UPDATE users
          SET failed_login_count = CASE WHEN $2::int >= $3::int THEN 0 ELSE $2::int END,
              locked_until = CASE WHEN $2::int >= $3::int THEN now() + make_interval(mins => $4::int) ELSE NULL END
        WHERE id = $1`,
      [user.id, failed, MAX_FAILED_LOGINS, LOCK_MINUTES],
    );
    return { ok: false, message: generic };
  }
  await query("UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = now() WHERE id = $1", [
    user.id,
  ]);
  await createSession(user.id);
  await query(
    "INSERT INTO audit_logs(user_id, user_email, action, entity_type, entity_id, summary, ip) VALUES ($1::uuid,$2,'login','user',$1::text,'Signed in',$3)",
    [user.id, user.email, (await clientMeta()).ip],
  );
  return { ok: true, mustChangePassword: user.must_change_password };
}

export async function createSession(userId: string): Promise<void> {
  const token = crypto.randomBytes(32).toString("base64url");
  const meta = await clientMeta();
  const hours = ttlHours();
  await query(
    `INSERT INTO sessions(user_id, token_hash, expires_at, ip, user_agent)
     VALUES ($1, $2, now() + make_interval(hours => $3::int), $4, $5)`,
    [userId, hashToken(token), Math.max(1, Math.round(hours)), meta.ip, meta.userAgent],
  );
  // Opportunistic clean-up of expired sessions.
  await query("DELETE FROM sessions WHERE expires_at < now() - interval '1 day'");
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: hours * 3600,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessionsFor(userId: string, exceptCurrent = false): Promise<void> {
  if (exceptCurrent) {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (token) {
      await query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [userId, hashToken(token)]);
      return;
    }
  }
  await query("DELETE FROM sessions WHERE user_id = $1", [userId]);
}

/** Returns the signed-in user (cached per request) or null. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = await queryOne<{
    id: string;
    email: string;
    name: string;
    role: Role;
    must_change_password: boolean;
  }>(
    `SELECT u.id, u.email, u.name, u.role, u.must_change_password
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active`,
    [hashToken(token)],
  );
  if (!row) return null;
  const scopes = await query<{ chapter_id: string | null; sub_chapter_id: string | null; parent_id: string | null }>(
    `SELECT us.chapter_id, us.sub_chapter_id, s.chapter_id AS parent_id
       FROM user_scopes us LEFT JOIN sub_chapters s ON s.id = us.sub_chapter_id
      WHERE us.user_id = $1`,
    [row.id],
  );
  const subChapterParents: Record<string, string> = {};
  for (const s of scopes) if (s.sub_chapter_id && s.parent_id) subChapterParents[s.sub_chapter_id] = s.parent_id;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    mustChangePassword: row.must_change_password,
    chapterIds: scopes.filter((s) => s.chapter_id).map((s) => s.chapter_id as string),
    subChapterIds: scopes.filter((s) => s.sub_chapter_id).map((s) => s.sub_chapter_id as string),
    subChapterParents,
  };
});

/** For server components / pages: redirects to /login when not signed in. */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowPasswordChange) redirect("/change-password");
  return user;
}
