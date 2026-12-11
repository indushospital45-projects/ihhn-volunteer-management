// Removes dummy/test data while keeping Affiliations, Board / Executive / Non-Executive members, users, lookup data
// and audit logs. The local app and the live site share ONE database: this changes production.
//
// Usage:  npm run db:cleanup                                  (DRY RUN: prints counts, changes nothing)
//         npm run db:cleanup -- --confirm                     (deletes, in ONE transaction)
// Options (both off by default; try them in a dry run first):
//         --delete-empty-chapters  also delete Chapters (table sub_chapters) that have no members, no kept volunteers
//                                  and no user scopes. Postgres then clears sub_chapter_id on audit log rows that
//                                  point to them (ON DELETE SET NULL); the audit rows themselves stay.
//         --drop-demo-key          also delete app_settings 'demo_data' (the list "npm run db:demo -- --remove"
//                                  uses), so a later demo removal cannot delete the kept demo board members.
//
// Members are volunteers (unit_members.volunteer_id, ON DELETE RESTRICT), so every volunteer linked to a membership
// is kept; only their other links (programs, tasks, leadership, events, ratings, categories...) are deleted.
// No TRUNCATE and no reliance on ON DELETE CASCADE: every table is deleted from explicitly, children first.
import pg from "pg";
import { connectionString } from "./_env.mjs";

const args = process.argv.slice(2);
const confirm = args.includes("--confirm");
const deleteEmptyChapters = args.includes("--delete-empty-chapters");
const dropDemoKey = args.includes("--drop-demo-key");
const known = new Set(["--confirm", "--delete-empty-chapters", "--drop-demo-key"]);
const unknown = args.filter((a) => !known.has(a));
if (unknown.length) {
  console.error(`Unknown option(s): ${unknown.join(" ")}`);
  process.exit(1);
}

// A volunteer that is linked to a membership: always kept.
const MEMBER_VOL = "EXISTS (SELECT 1 FROM unit_members um WHERE um.volunteer_id = volunteers.id)";
// A chapter that may be deleted: no members, no kept volunteer homed in it, no user scope on it.
const EMPTY_CHAPTER = `NOT EXISTS (SELECT 1 FROM unit_members um WHERE um.sub_chapter_id = sub_chapters.id)
  AND NOT EXISTS (SELECT 1 FROM volunteers v WHERE v.sub_chapter_id = sub_chapters.id
                    AND EXISTS (SELECT 1 FROM unit_members um WHERE um.volunteer_id = v.id))
  AND NOT EXISTS (SELECT 1 FROM user_scopes us WHERE us.sub_chapter_id = sub_chapters.id)`;

// Delete steps in foreign-key order (children before parents). where = null → every row.
const STEPS = [
  // events
  { table: "event_sponsors", where: null },
  { table: "event_ticket_categories", where: null },
  { table: "event_volunteers", where: null },
  { table: "volunteer_ratings", where: null },
  { table: "events", where: null },
  // tasks (before program plan activities: tasks.plan_activity_id)
  { table: "task_updates", where: null },
  { table: "task_assignees", where: null },
  { table: "tasks", where: null },
  // programs
  { table: "program_plan_assignees", where: null },
  { table: "program_plan_activities", where: null },
  { table: "program_plans", where: null },
  { table: "program_assignments", where: null },
  { table: "volunteer_programs", where: null },
  { table: "program_associations", where: null },
  { table: "program_work_areas", where: null },
  { table: "programs", where: null },
  // volunteer links
  { table: "leadership_assignments", where: null },
  { table: "volunteer_category_links", where: null },
  { table: "volunteer_support_area_links", where: null },
  // volunteers that are not members
  { table: "volunteers", where: `NOT ${MEMBER_VOL}` },
  // history
  { table: "import_runs", where: null },
  // optional
  ...(deleteEmptyChapters ? [{ table: "sub_chapters", where: EMPTY_CHAPTER }] : []),
  ...(dropDemoKey ? [{ table: "app_settings", where: "key = 'demo_data'" }] : []),
];

// Tables whose row count must not change at all.
const KEEP = [
  "chapters", "unit_members", "board_members",
  "users", "sessions", "user_scopes",
  "leadership_roles", "volunteer_categories", "support_areas", "work_areas",
  "app_settings", "schema_migrations", "audit_logs",
  "sub_chapters",
];
const PARTIAL = new Set(["volunteers", "sub_chapters", "app_settings"]);
const strictKeep = KEEP.filter((t) => !STEPS.some((s) => s.table === t));

const q = (id) => `"${id.replace(/"/g, '""')}"`;

async function countAll(client, tables) {
  const out = {};
  for (const t of tables) out[t] = (await client.query(`SELECT count(*)::int AS n FROM ${q(t)}`)).rows[0].n;
  return out;
}

async function memberFingerprint(client) {
  const { rows } = await client.query(`
    SELECT CASE WHEN chapter_id IS NOT NULL THEN 'affiliation' ELSE 'chapter' END AS level,
           member_type, status, count(*)::int AS n
    FROM unit_members GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`);
  return JSON.stringify(rows);
}

function printTable(title, rows) {
  console.log(`\n${title}`);
  console.table(rows);
}

const client = new pg.Client({ connectionString: connectionString() });
await client.connect();

let exitCode = 0;
try {
  await client.query(confirm ? "BEGIN" : "BEGIN READ ONLY");

  // ---- schema check: every table must be known, so nothing new is silently skipped or touched
  const tables = (await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`)).rows.map((r) => r.table_name);
  const classified = new Set([...KEEP, ...STEPS.map((s) => s.table), "volunteers", "sub_chapters", "app_settings"]);
  const unclassified = tables.filter((t) => !classified.has(t));
  if (unclassified.length) {
    throw new Error(`Unclassified table(s): ${unclassified.join(", ")}. Add them to KEEP or STEPS before running.`);
  }

  if (confirm) {
    // Block writes from the live site to every table this script deletes from or checks (reads still work),
    // so the before/after counts are exact. Held only for the few seconds the transaction takes.
    const lockList = [...new Set([...STEPS.map((s) => s.table), ...KEEP])];
    await client.query(`LOCK TABLE ${lockList.map(q).join(", ")} IN EXCLUSIVE MODE`);
  }

  const before = await countAll(client, tables);
  const membersBefore = await memberFingerprint(client);

  // ---- plan (counts what each step would delete, in order, as if earlier steps had run)
  const plan = [];
  for (const s of STEPS) {
    let n;
    if (s.table === "sub_chapters" && !confirm) {
      // in a dry run the non-member volunteers still exist; count as if they were gone
      n = (await client.query(`SELECT count(*)::int AS n FROM sub_chapters WHERE ${EMPTY_CHAPTER}`)).rows[0].n;
    } else {
      n = (await client.query(`SELECT count(*)::int AS n FROM ${q(s.table)}${s.where ? ` WHERE ${s.where}` : ""}`)).rows[0].n;
    }
    plan.push({ table: s.table, rows_now: before[s.table], to_delete: n, will_remain: before[s.table] - n });
  }
  printTable(confirm ? "DELETE plan" : "DRY RUN - rows that would be deleted", plan);

  if (deleteEmptyChapters) {
    const a = (await client.query(
      `SELECT count(*)::int AS n FROM audit_logs a JOIN sub_chapters ON sub_chapters.id = a.sub_chapter_id WHERE ${EMPTY_CHAPTER}`)).rows[0].n;
    console.log(`Note: ${a} audit log row(s) point to chapters being deleted; their sub_chapter_id will be set to NULL.`);
  } else {
    console.log("Chapters (sub_chapters) are kept. Add --delete-empty-chapters to delete those without members.");
  }
  if (!dropDemoKey) console.log("app_settings 'demo_data' is kept. Add --drop-demo-key to delete it.");

  printTable(
    "KEEP tables - rows that stay unchanged",
    strictKeep.map((t) => ({ table: t, rows: before[t] })),
  );

  const kept = (await client.query(`SELECT count(*)::int AS n FROM volunteers WHERE ${MEMBER_VOL}`)).rows[0].n;
  console.log(`Volunteers kept because they are members: ${kept}`);

  if (!confirm) {
    console.log("\nDRY RUN: nothing was changed. Run with --confirm to delete.");
    await client.query("ROLLBACK");
  } else {
    // ---- delete
    console.log("\nDeleting...");
    for (const s of STEPS) {
      const r = await client.query(`DELETE FROM ${q(s.table)}${s.where ? ` WHERE ${s.where}` : ""}`);
      console.log(`  ${s.table}: ${r.rowCount} deleted`);
    }

    // ---- volunteer code sequence: next code after the highest kept one (VOL-00001 if none are left)
    const maxCode = (await client.query(
      `SELECT max(substring(volunteer_code FROM '^VOL-(\\d+)$')::bigint) AS m FROM volunteers`)).rows[0].m;
    if (maxCode === null) {
      await client.query("SELECT setval('volunteer_code_seq', 1, false)");
      console.log("volunteer_code_seq reset: next code is VOL-00001");
    } else {
      await client.query("SELECT setval('volunteer_code_seq', $1, true)", [maxCode]);
      console.log(`volunteer_code_seq reset: next code is VOL-${String(Number(maxCode) + 1).padStart(5, "0")}`);
    }

    // ---- verify before commit
    const after = await countAll(client, tables);
    const problems = [];
    for (const t of strictKeep) {
      if (after[t] !== before[t]) problems.push(`${t}: ${before[t]} -> ${after[t]}`);
    }
    if ((await memberFingerprint(client)) !== membersBefore) problems.push("unit_members by level/type/status changed");
    for (const p of plan) {
      if (after[p.table] !== p.will_remain) problems.push(`${p.table}: expected ${p.will_remain} left, found ${after[p.table]}`);
    }
    if (problems.length) throw new Error(`Verification failed, nothing was changed:\n  ${problems.join("\n  ")}`);

    await client.query("COMMIT");
    console.log("\nCOMMITTED.");

    const final = await countAll(client, tables);
    printTable(
      "Final row counts",
      tables.map((t) => ({
        table: t,
        before: before[t],
        after: final[t],
        group: strictKeep.includes(t) ? "KEEP" : PARTIAL.has(t) ? "PARTIAL" : "DELETE",
      })),
    );
    const same = (t) => (final[t] === before[t] ? "OK (unchanged)" : "CHANGED");
    console.log(`Affiliations (chapters): ${before.chapters} -> ${final.chapters}  ${same("chapters")}`);
    console.log(`Members (unit_members):  ${before.unit_members} -> ${final.unit_members}  ${same("unit_members")}`);
    console.log(`Old board list:          ${before.board_members} -> ${final.board_members}  ${same("board_members")}`);
  }
} catch (err) {
  exitCode = 1;
  try { await client.query("ROLLBACK"); } catch {}
  console.error(`\nERROR - rolled back, nothing was changed.\n${err.message}`);
} finally {
  await client.end();
}
process.exit(exitCode);
