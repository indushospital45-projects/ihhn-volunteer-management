// Seeds the chapter structure provided by IHHN (main chapters and the
// sub-chapters shown in the proposal). Safe to run more than once.
// No volunteers or personal data are created - import those from Excel.
import pg from "pg";
import { connectionString } from "./_env.mjs";

// Listed in display order (stored as sort_order).
const structure = [
  { chapter: "Friends of Indus Hospital - US", subs: ["Seattle", "Houston", "Dallas"] },
  { chapter: "Indus Development Foundation - Canada", subs: ["Toronto", "Calgary"] },
  { chapter: "Indus Health Network UK", subs: [] },
  { chapter: "Indus Health Australia", subs: ["Sydney", "Brisbane", "Melbourne"] },
  { chapter: "Indus Hospital UAE", subs: [] },
  { chapter: "Friends of Indus Hospital - Germany", subs: [] },
  { chapter: "Friends of Indus Hospital - Switzerland", subs: [] },
  { chapter: "Friends of Indus Hospital - Spain", subs: [] },
  { chapter: "Friends of Indus Hospital - Norway", subs: [] },
  { chapter: "Friends of Indus Hospital - Denmark", subs: [] },
  { chapter: "Friends of Indus Hospital - Ireland", subs: [] },
  { chapter: "Friends of Indus Hospital - Finland", subs: [] },
  { chapter: "Indus Health France", subs: [] },
  { chapter: "Indus Health Netherlands", subs: [] },
];

const client = new pg.Client({ connectionString: connectionString() });
try {
  await client.connect();
  await client.query("BEGIN");
  for (const [i, s] of structure.entries()) {
    const order = (i + 1) * 10;
    let chapter = (await client.query("SELECT id FROM chapters WHERE lower(name)=lower($1)", [s.chapter])).rows[0];
    if (!chapter) {
      chapter = (await client.query(
        "INSERT INTO chapters(name, sort_order) VALUES ($1,$2) RETURNING id", [s.chapter, order])).rows[0];
    }
    for (const sub of s.subs) {
      await client.query(
        `INSERT INTO sub_chapters(chapter_id, name, city) VALUES ($1,$2,$2)
         ON CONFLICT (chapter_id, lower(name)) DO NOTHING`, [chapter.id, sub]);
    }
    console.log(`  ${s.chapter}${s.subs.length ? " - " + s.subs.join(", ") : ""}`);
  }
  await client.query("COMMIT");
  console.log("Seed complete.");
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(err.message || err);
  process.exitCode = 1;
} finally {
  await client.end();
}
