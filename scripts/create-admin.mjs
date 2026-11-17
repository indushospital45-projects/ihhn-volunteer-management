// Creates the first Super Admin account with a one-time temporary password.
// Usage:  npm run create-admin -- --email you@example.org --name "Your Name"
// The user must change the password at first sign-in.
// Refuses to run if a Super Admin already exists, unless --force is given.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import { connectionString } from "./_env.mjs";

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}
const email = (arg("email") || "").trim().toLowerCase();
const name = (arg("name") || "").trim();
const force = process.argv.includes("--force");

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
  console.error('Usage: npm run create-admin -- --email you@example.org --name "Your Name"');
  process.exit(1);
}

const client = new pg.Client({ connectionString: connectionString() });
try {
  await client.connect();
  const existing = await client.query("SELECT count(*)::int AS n FROM users WHERE role='super_admin'");
  if (existing.rows[0].n > 0 && !force) {
    console.error("A Super Admin already exists. Create further users inside the application (User Management).");
    console.error("Use --force only if you are locked out.");
    process.exit(1);
  }
  const password = crypto.randomBytes(12).toString("base64url");
  const hash = await bcrypt.hash(password, 12);
  await client.query(
    `INSERT INTO users(email, name, password_hash, role, must_change_password)
     VALUES ($1,$2,$3,'super_admin',true)
     ON CONFLICT (lower(email)) DO UPDATE SET password_hash=EXCLUDED.password_hash, role='super_admin',
       is_active=true, must_change_password=true, failed_login_count=0, locked_until=NULL`,
    [email, name, hash]);
  console.log("\nSuper Admin ready.");
  console.log(`  Email:              ${email}`);
  console.log(`  Temporary password: ${password}`);
  console.log("\nSign in and you will be asked to set a new password. This password is shown only once.\n");
} catch (err) {
  console.error(err.message || err);
  process.exitCode = 1;
} finally {
  await client.end();
}
