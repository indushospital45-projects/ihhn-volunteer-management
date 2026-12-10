// Loads DEMO data (volunteers, leadership, programs, tasks, board members) into the seeded chapter structure,
// so the screens and dashboards have something to show. Every name and email is fictional.
// Usage:  npm run db:demo            (load demo data; run "npm run db:seed" first)
//         npm run db:demo -- --remove (delete everything this script created)
// The IDs of created rows are stored in app_settings('demo_data') so removal is exact.
import pg from "pg";
import { connectionString } from "./_env.mjs";

const remove = process.argv.includes("--remove");

// Deterministic pseudo-random numbers so every run produces the same data.
let seed = 20261029;
function rand() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (min, max) => min + Math.floor(rand() * (max - min + 1));

function day(offset) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

const firstNames = [
  "Ayesha", "Omar", "Fatima", "Bilal", "Sara", "Hamza", "Zainab", "Usman", "Maryam", "Ali", "Hina", "Imran",
  "Noor", "Faisal", "Sana", "Kamran", "Amina", "Tariq", "Rabia", "Saad", "Mehreen", "Adeel", "Iqra", "Yusuf",
  "Daniel", "Emma", "Lukas", "Sofia", "Noah", "Olivia", "Elias", "Mia", "Lars", "Ingrid", "Pablo", "Lucia",
  "Hugo", "Chloe", "Mikko", "Aino", "Sven", "Freya", "James", "Grace", "Liam", "Chen", "Priya", "Arjun",
];
const lastNames = [
  "Khan", "Ahmed", "Malik", "Hussain", "Siddiqui", "Qureshi", "Sheikh", "Raza", "Chaudhry", "Butt", "Mirza",
  "Farooq", "Iqbal", "Javed", "Nadeem", "Haider", "Baig", "Rehman", "Schmidt", "Müller", "Jensen", "Hansen",
  "García", "Martin", "Virtanen", "de Vries", "Meier", "Smith", "Brown", "Wilson", "Tremblay", "Nguyen",
];
const professions = [
  "Physician", "Nurse", "Software Engineer", "Accountant", "Teacher", "Pharmacist", "Student", "Lawyer",
  "Marketing Manager", "Civil Engineer", "Data Analyst", "Business Owner", "Dentist", "Architect", "Consultant",
];
const designations = ["Volunteer", "Volunteer", "Volunteer", "Senior Volunteer", "Event Volunteer", "Outreach Volunteer"];
const skillSets = [
  "Event planning, public speaking", "Social media, graphic design", "Fundraising, donor relations",
  "Medical outreach, first aid", "Finance, bookkeeping", "Photography, video editing", "Community outreach",
  "Website maintenance", "Corporate partnerships", "Translation (Urdu/English)", "Logistics, procurement",
];

// Dialing code and sample cities per main chapter (matched by chapter name).
const chapterInfo = {
  "Friends of Indus Hospital - US": { code: "+1", cities: ["New York", "Chicago", "Los Angeles"] },
  "Indus Development Foundation - Canada": { code: "+1", cities: ["Ottawa", "Vancouver", "Mississauga"] },
  "Indus Health Network UK": { code: "+44", cities: ["London", "Birmingham", "Manchester"] },
  "Indus Health Australia": { code: "+61", cities: ["Perth", "Adelaide"] },
  "Indus Hospital UAE": { code: "+971", cities: ["Dubai", "Abu Dhabi", "Sharjah"] },
  "Friends of Indus Hospital - Ireland": { code: "+353", cities: ["Dublin", "Cork"] },
  "Friends of Indus Hospital - Germany": { code: "+49", cities: ["Berlin", "Munich", "Frankfurt"] },
  "Friends of Indus Hospital - Switzerland": { code: "+41", cities: ["Zurich", "Geneva", "Basel"] },
  "Friends of Indus Hospital - Denmark": { code: "+45", cities: ["Copenhagen", "Aarhus"] },
  "Friends of Indus Hospital - Norway": { code: "+47", cities: ["Oslo", "Bergen"] },
  "Friends of Indus Hospital - Spain": { code: "+34", cities: ["Madrid", "Barcelona"] },
  "Indus Health France": { code: "+33", cities: ["Paris", "Lyon"] },
  "Friends of Indus Hospital - Finland": { code: "+358", cities: ["Helsinki", "Espoo"] },
  "Indus Health Netherlands": { code: "+31", cities: ["Amsterdam", "Rotterdam"] },
};

const programDefs = [
  { name: "Annual Fundraising Gala", status: "active", start: -120, months: 6, desc: "Yearly gala dinner raising funds for free patient care." },
  { name: "Zakat & Ramadan Campaign", status: "planned", start: 90, months: 3, desc: "Zakat and Sadaqah collection drive during Ramadan." },
  { name: "Medical Volunteer Exchange", status: "active", start: -300, months: 12, desc: "Overseas doctors and nurses volunteering at IHHN hospitals." },
  { name: "Blood Donation Awareness", status: "paused", start: -200, months: 12, desc: "Awareness sessions promoting thalassemia and blood donation." },
  { name: "Youth Ambassadors", status: "active", start: -60, months: 12, desc: "University students representing IHHN on campus." },
  { name: "Corporate Matching Gifts", status: "completed", start: -400, months: 12, desc: "Employer matching gift partnerships." },
];

const taskTitles = [
  "Book venue for fundraising dinner", "Prepare donor thank-you letters", "Update chapter social media calendar",
  "Organise volunteer orientation session", "Collect pledges from community event", "Design campaign flyers",
  "Contact local mosques for Zakat drive", "Submit quarterly donation report", "Recruit university ambassadors",
  "Arrange speakers for awareness seminar", "Follow up with corporate sponsors", "Coordinate visa letters for medical volunteers",
  "Set up online donation page", "Plan Ramadan iftar fundraiser", "Translate brochure into local language",
  "Prepare annual chapter budget", "Order event banners and merchandise", "Record testimonial videos",
];

const boardPositions = [
  ["Chair", 10], ["Vice Chair", 20], ["Treasurer", 30], ["Secretary", 40], ["Board Member", 50], ["Board Member", 60], ["Advisor", 70],
];
const organizations = ["City General Hospital", "Northbridge Capital", "University Medical Centre", "Crescent Foundation", "Atlas Engineering", "Greenfield Law LLP", "Meridian Consulting"];
const expertiseSets = ["Governance, strategy", "Fundraising, donor relations", "Finance, audit", "Healthcare management", "Legal, compliance", "Community engagement", "Marketing, communications"];

/** 4–7 board members per affiliation (plus a former one for some). Each is a demo volunteer with a Board
 *  membership at affiliation level (Members tab, table unit_members). Returns the ids of both. */
async function addBoardMembers(client) {
  const chapters = (await client.query(
    "SELECT c.id, c.name FROM chapters c WHERE c.is_active ORDER BY c.sort_order")).rows;
  const admin = (await client.query("SELECT id FROM users WHERE role='super_admin' ORDER BY created_at LIMIT 1")).rows[0];
  const out = { members: [], volunteers: [] };
  for (const chapter of chapters) {
    const info = chapterInfo[chapter.name] ?? { code: "+1", cities: ["-"] };
    const n = between(4, 7);
    for (let i = 0; i <= n; i++) {
      const former = i === n; // last one is a past member
      if (former && rand() < 0.5) continue;
      const [position] = former ? ["Board Member"] : boardPositions[i];
      const first = pick(firstNames);
      const last = pick(lastNames);
      const profession = pick(professions);
      const org = pick(organizations);
      const start = former ? day(-between(1500, 2500)) : day(-between(100, 1400));
      let email;
      do {
        email = `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[^a-z.]/g, "") + `.board${between(1, 999)}@example.org`;
      } while ((await client.query("SELECT 1 FROM volunteers WHERE lower(email) = $1", [email])).rowCount);
      const v = (await client.query(
        `INSERT INTO volunteers(full_name, email, phone_code, phone, chapter_id, city, profession, skills, status, notes, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Demo record',$10,$10) RETURNING id`,
        [`${first} ${last}`, email, info.code, String(between(200000000, 999999999)), chapter.id, pick(info.cities), profession,
          pick(expertiseSets), former ? "inactive" : "active", admin?.id ?? null],
      )).rows[0];
      out.volunteers.push(v.id);
      const m = (await client.query(
        `INSERT INTO unit_members(chapter_id, volunteer_id, member_type, position, start_date, end_date, status, notes, created_by, updated_by)
         VALUES ($1,$2,'board',$3,$4,$5,$6,$7,$8,$8) RETURNING id`,
        [chapter.id, v.id, position, start, former ? day(-between(200, 900)) : null, former ? "former" : "active",
          `Organization: ${org}`, admin?.id ?? null],
      )).rows[0];
      out.members.push(m.id);
    }
  }
  return out;
}

/** Demo board members: new format (unit_members + volunteers) and the old one (board_members ids, moved into
 *  unit_members by migration 023, which also created a volunteer for each). */
async function removeDemoBoard(client, ids) {
  if (ids.boardMembers?.length) {
    await client.query("DELETE FROM unit_members WHERE id = ANY($1::uuid[])", [ids.boardMembers]);
    await client.query("DELETE FROM volunteers WHERE id = ANY($1::uuid[])", [ids.boardVolunteers ?? []]);
  }
  const legacy = ids.board ?? [];
  if (!legacy.length) return;
  const hasLegacyCol = (await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_name = 'unit_members' AND column_name = 'legacy_board_member_id'")).rowCount;
  if (hasLegacyCol) {
    const moved = (await client.query(
      "DELETE FROM unit_members WHERE legacy_board_member_id = ANY($1::uuid[]) RETURNING volunteer_id", [legacy])).rows;
    // only the volunteers 023 created for them, and only if nothing else uses them now
    await client.query(
      `DELETE FROM volunteers v WHERE v.id = ANY($1::uuid[]) AND v.notes LIKE 'Created from the old Board Members list%'
         AND NOT EXISTS (SELECT 1 FROM unit_members um WHERE um.volunteer_id = v.id)`,
      [moved.map((r) => r.volunteer_id)],
    );
  }
  if ((await client.query("SELECT to_regclass('board_members') AS t")).rows[0].t) {
    // the old table is read-only since 023; this demo clean-up is the one allowed change
    await client.query("ALTER TABLE board_members DISABLE TRIGGER USER");
    await client.query("DELETE FROM board_members WHERE id = ANY($1::uuid[])", [legacy]);
    await client.query("ALTER TABLE board_members ENABLE TRIGGER USER");
  }
}

async function removeDemo(client) {
  const row = (await client.query("SELECT value FROM app_settings WHERE key='demo_data'")).rows[0];
  if (!row) {
    console.log("No demo data found.");
    return;
  }
  const ids = row.value;
  await removeDemoBoard(client, ids);
  await client.query("DELETE FROM tasks WHERE id = ANY($1::uuid[])", [ids.tasks]);
  await client.query("DELETE FROM leadership_assignments WHERE id = ANY($1::uuid[])", [ids.leadership]);
  await client.query("DELETE FROM programs WHERE id = ANY($1::uuid[])", [ids.programs]);
  await client.query("DELETE FROM volunteers WHERE id = ANY($1::uuid[])", [ids.volunteers]);
  await client.query("DELETE FROM app_settings WHERE key='demo_data'");
  console.log(
    `Removed ${ids.volunteers.length} volunteers, ${ids.leadership.length} management roles, ` +
      `${ids.programs.length} programs, ${ids.tasks.length} tasks and ${(ids.board ?? ids.boardMembers ?? []).length} board members.`,
  );
}

async function loadDemo(client) {
  const existing = (await client.query("SELECT value FROM app_settings WHERE key='demo_data'")).rows[0];
  if (existing && !existing.value.board && !existing.value.boardMembers) {
    const board = await addBoardMembers(client);
    await client.query("UPDATE app_settings SET value = $1 WHERE key='demo_data'", [
      JSON.stringify({ ...existing.value, boardMembers: board.members, boardVolunteers: board.volunteers }),
    ]);
    console.log(`Added ${board.members.length} demo board members to the existing demo data.`);
    return;
  }
  if (existing) {
    console.error('Demo data is already loaded. Run "npm run db:demo -- --remove" first to reload it.');
    process.exitCode = 1;
    return;
  }
  const chapters = (await client.query(
    `SELECT c.id, c.name FROM chapters c WHERE c.is_active ORDER BY c.name`)).rows;
  if (!chapters.length) {
    console.error('No chapters found. Run "npm run db:seed" first.');
    process.exitCode = 1;
    return;
  }
  const subs = (await client.query("SELECT id, chapter_id, name FROM sub_chapters WHERE is_active ORDER BY name")).rows;
  const roles = Object.fromEntries((await client.query("SELECT id, name FROM leadership_roles")).rows.map((r) => [r.name, r.id]));
  const admin = (await client.query("SELECT id FROM users WHERE role='super_admin' ORDER BY created_at LIMIT 1")).rows[0];
  const adminId = admin?.id ?? null;
  const created = { volunteers: [], leadership: [], programs: [], tasks: [] };
  const usedEmails = new Set();

  // ---- volunteers
  const byUnit = new Map(); // key chapterId|subId -> volunteers
  const byChapter = new Map();
  async function addVolunteer(chapter, sub) {
    const info = chapterInfo[chapter.name] ?? { code: "+1", cities: ["-"] };
    let first, last, email;
    do {
      first = pick(firstNames);
      last = pick(lastNames);
      email = `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[^a-z.]/g, "") + `${between(1, 99)}@example.org`;
    } while (usedEmails.has(email));
    usedEmails.add(email);
    const status = rand() < 0.8 ? "active" : pick(["inactive", "on_leave"]);
    const onboarding = status === "active" ? pick(["completed", "completed", "completed", "in_progress", "not_started"]) : pick(["completed", "in_progress"]);
    const v = (await client.query(
      `INSERT INTO volunteers(full_name, email, phone_code, phone, chapter_id, sub_chapter_id, city, designation, profession,
                              date_of_birth, start_date, status, onboarding_status, skills, notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16) RETURNING id, full_name`,
      [
        `${first} ${last}`, email, info.code, String(between(200000000, 999999999)), chapter.id, sub?.id ?? null,
        sub?.name ?? pick(info.cities), pick(designations), pick(professions),
        `${between(1965, 2005)}-${String(between(1, 12)).padStart(2, "0")}-${String(between(1, 28)).padStart(2, "0")}`,
        day(-between(30, 1500)), status, onboarding, pick(skillSets), "Demo record", adminId,
      ],
    )).rows[0];
    created.volunteers.push(v.id);
    const key = `${chapter.id}|${sub?.id ?? ""}`;
    byUnit.set(key, [...(byUnit.get(key) ?? []), v]);
    byChapter.set(chapter.id, [...(byChapter.get(chapter.id) ?? []), v]);
    return v;
  }
  for (const chapter of chapters) {
    const chapterSubs = subs.filter((s) => s.chapter_id === chapter.id);
    const direct = chapterSubs.length ? between(2, 3) : between(3, 6);
    for (let i = 0; i < direct; i++) await addVolunteer(chapter, null);
    for (const sub of chapterSubs) {
      const n = between(3, 5);
      for (let i = 0; i < n; i++) await addVolunteer(chapter, sub);
    }
  }

  // ---- leadership
  async function assign(volunteer, roleName, chapterId, subId, opts = {}) {
    if (!roles[roleName]) return;
    const r = (await client.query(
      `INSERT INTO leadership_assignments(volunteer_id, role_id, chapter_id, sub_chapter_id, start_date, end_date, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [volunteer.id, roles[roleName], chapterId, subId, opts.start ?? day(-between(60, 700)), opts.end ?? null,
        opts.end ? "ended" : "active", adminId],
    )).rows[0];
    created.leadership.push(r.id);
  }
  for (const chapter of chapters) {
    const direct = byUnit.get(`${chapter.id}|`) ?? [];
    if (direct[0]) await assign(direct[0], "Affiliation Lead", chapter.id, null);
    if (direct[1] && rand() < 0.6) await assign(direct[1], "Affiliation Co-Lead", chapter.id, null);
    // A past lead, to show leadership history.
    if (direct[1] && rand() < 0.4) await assign(direct[1], "Affiliation Lead", chapter.id, null, { start: day(-900), end: day(-200) });
    for (const sub of subs.filter((s) => s.chapter_id === chapter.id)) {
      const members = byUnit.get(`${chapter.id}|${sub.id}`) ?? [];
      if (members[0]) await assign(members[0], "Chapter Lead", chapter.id, sub.id);
      if (members[1] && rand() < 0.5) await assign(members[1], "Coordinator", chapter.id, sub.id);
    }
  }

  // ---- programs, associations, volunteer participation
  const programs = [];
  for (const p of programDefs) {
    const all = [...byChapter.values()].flat();
    const prog = (await client.query(
      // end date = start date + duration − 1 day (program_end_date() comes from migration 009)
      `INSERT INTO programs(name, status, start_date, duration_months, end_date, admin_notes, created_by)
       VALUES ($1,$2,$3::date,$4,program_end_date($3::date,$4),$5,$6) RETURNING id, name`,
      [p.name, p.status, day(p.start), p.months, `${p.desc}\n\nDemo record`, adminId],
    )).rows[0];
    // team per work area: a few volunteers in the "General" work area, the first one as its lead
    const general = (await client.query("SELECT id FROM work_areas WHERE lower(name) = 'general'")).rows[0]?.id
      ?? (await client.query("INSERT INTO work_areas (name, sort_order) VALUES ('General', 5) RETURNING id")).rows[0].id;
    await client.query("INSERT INTO program_work_areas (program_id, work_area_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [prog.id, general]);
    const tagged = new Set([pick(all).id, pick(all).id, pick(all).id]);
    let first = true;
    for (const vid of tagged) {
      await client.query(
        "INSERT INTO program_assignments(program_id, volunteer_id, work_area_id, is_area_lead, created_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [prog.id, vid, general, first, adminId],
      );
      first = false;
    }
    created.programs.push(prog.id);
    const linked = chapters.filter(() => rand() < 0.55);
    if (!linked.length) linked.push(chapters[0]);
    for (const chapter of linked) {
      await client.query(
        `INSERT INTO program_associations(program_id, chapter_id, start_date, is_active, created_by) VALUES ($1,$2,$3,$4,$5)`,
        [prog.id, chapter.id, day(p.start), p.status !== "completed", adminId],
      );
      for (const v of byChapter.get(chapter.id) ?? []) {
        if (rand() < 0.45) {
          await client.query("INSERT INTO program_assignments(volunteer_id, program_id, work_area_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [v.id, prog.id, general]);
        }
      }
    }
    programs.push({ ...prog, chapterIds: linked.map((c) => c.id) });
  }

  // ---- tasks
  const statuses = ["todo", "todo", "in_progress", "in_progress", "in_progress", "blocked", "completed", "completed", "cancelled"];
  for (const chapter of chapters) {
    const n = between(2, 4);
    const chapterSubs = subs.filter((s) => s.chapter_id === chapter.id);
    for (let i = 0; i < n; i++) {
      const sub = chapterSubs.length && rand() < 0.5 ? pick(chapterSubs) : null;
      const status = pick(statuses);
      const progress = status === "completed" ? 100 : status === "todo" ? 0 : status === "cancelled" ? between(0, 40) : between(10, 90);
      const start = -between(5, 60);
      const due = start + between(7, 75); // some end up overdue
      const prog = programs.filter((p) => p.chapterIds.includes(chapter.id));
      const t = (await client.query(
        `INSERT INTO tasks(title, description, chapter_id, sub_chapter_id, program_id, priority, status, progress,
                           start_date, due_date, completed_at, assigned_by, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12,$12) RETURNING id`,
        [
          pick(taskTitles), "Demo task for illustration.", chapter.id, sub?.id ?? null,
          prog.length && rand() < 0.7 ? pick(prog).id : null, pick(["low", "medium", "medium", "high", "urgent"]),
          status, progress, day(start), day(due), status === "completed" ? new Date(Date.now() - between(1, 10) * 864e5) : null, adminId,
        ],
      )).rows[0];
      created.tasks.push(t.id);
      const pool = byUnit.get(`${chapter.id}|${sub?.id ?? ""}`) ?? byChapter.get(chapter.id) ?? [];
      const assignees = new Set([pick(pool), rand() < 0.4 ? pick(pool) : null].filter(Boolean).map((v) => v.id));
      for (const vid of assignees) {
        await client.query("INSERT INTO task_assignees(task_id, volunteer_id, assigned_by) VALUES ($1,$2,$3)", [t.id, vid, adminId]);
      }
      await client.query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'created','Task created')", [t.id, adminId]);
      if (status !== "todo") {
        await client.query(
          "INSERT INTO task_updates(task_id, user_id, kind, body, meta) VALUES ($1,$2,'status',$3,$4)",
          [t.id, adminId, `Status changed to ${status.replace("_", " ")}`, JSON.stringify({ from: "todo", to: status })],
        );
      }
      if (rand() < 0.4) {
        await client.query("INSERT INTO task_updates(task_id, user_id, kind, body) VALUES ($1,$2,'comment',$3)", [
          t.id, adminId, pick(["Waiting on confirmation from the venue.", "Shared the draft with the team.", "Need budget approval before proceeding.", "Great progress, thanks everyone!"]),
        ]);
      }
    }
  }

  const board = await addBoardMembers(client);
  created.boardMembers = board.members;
  created.boardVolunteers = board.volunteers;
  await client.query("INSERT INTO app_settings(key, value) VALUES ('demo_data', $1)", [JSON.stringify(created)]);
  console.log(
    `Demo data loaded: ${created.volunteers.length} volunteers, ${created.leadership.length} management roles, ` +
      `${created.programs.length} programs, ${created.tasks.length} tasks, ${board.members.length} board members.`,
  );
  console.log('Remove it any time with:  npm run db:demo -- --remove');
}

const client = new pg.Client({ connectionString: connectionString() });
try {
  await client.connect();
  await client.query("BEGIN");
  if (remove) await removeDemo(client);
  else await loadDemo(client);
  await client.query(process.exitCode ? "ROLLBACK" : "COMMIT");
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(err.message || err);
  process.exitCode = 1;
} finally {
  await client.end();
}
