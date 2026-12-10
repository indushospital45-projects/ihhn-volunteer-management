// Applies SQL files in db/migrations in order. Each file runs once, inside a transaction.
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { connectionString } from "./_env.mjs";

const dir = path.join(process.cwd(), "db", "migrations");
const client = new pg.Client({ connectionString: connectionString() });
// Show RAISE NOTICE output of a migration (e.g. the summary printed by 023), but not "already exists, skipping" noise.
client.on("notice", (n) => {
  if (!/(already exists|does not exist), skipping/.test(n.message)) console.log(`
  ${n.message}`);
});

try {
  await client.connect();
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const applied = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    process.stdout.write(`Applying ${file} ... `);
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log("done");
      count++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.log("FAILED");
      throw err;
    }
  }
  console.log(count ? `${count} migration(s) applied.` : "Database is already up to date.");
} catch (err) {
  console.error(err.message || err);
  process.exitCode = 1;
} finally {
  await client.end();
}
