import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne } from "./db";
import { canManageChapter, canManageReference, canManageUnit, type SessionUser } from "./permissions";
import { volunteerSchema, type VolunteerInput } from "./validation";
import { findDuplicates, insertVolunteer, updateVolunteerRow } from "./data/volunteers";
import { checkAssignmentRules } from "./data/leadership";
import { audit } from "./audit";
import type { ImportEntity, ImportMode } from "./import-fields";

export interface RowResult {
  row: number;
  status: "created" | "updated" | "skipped" | "error";
  message?: string;
  warnings?: string[];
}

class RowError extends Error {}

const UNIT_KEYS = new Set(["chapter", "sub_chapter"]);

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function iso(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

/** Accepts 2024-03-15, 15-Mar-2024, 15/03/2024 (day first), Excel serial numbers, or a bare year (→ 1 January). */
export function parseDateLoose(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,9})[-\s/,]+(\d{4})$/))) {
    const mon = MONTHS[m[2].slice(0, 3).toLowerCase()];
    return mon ? iso(+m[3], mon, +m[1]) : null;
  }
  if ((m = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/))) {
    const mon = MONTHS[m[1].slice(0, 3).toLowerCase()];
    return mon ? iso(+m[3], mon, +m[2]) : null;
  }
  if ((m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/))) return iso(+m[3], +m[2], +m[1]);
  if (/^\d{4}$/.test(s)) {
    const y = +s;
    return y >= 1900 && y <= 2100 ? `${y}-01-01` : null;
  }
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    // Excel serial date (days since 1899-12-30)
    const days = Math.floor(+s);
    if (days > 0 && days < 80000) return new Date(Date.UTC(1899, 11, 30) + days * 86400000).toISOString().slice(0, 10);
  }
  return null;
}

function text(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  return s ? s : null;
}

function enumValue<T extends string>(v: unknown, allowed: Record<string, T>, field: string): T | undefined {
  const s = text(v);
  if (!s) return undefined;
  const key = s.toLowerCase().replace(/[\s_-]+/g, "");
  const hit = allowed[key];
  if (!hit) throw new RowError(`${field}: "${s}" is not a recognised value`);
  return hit;
}

const STATUS = { active: "active", inactive: "inactive", onleave: "on_leave", leave: "on_leave" } as const;
const ONBOARDING = { completed: "completed", complete: "completed", done: "completed", inprogress: "in_progress", ongoing: "in_progress", notstarted: "not_started", pending: "not_started" } as const;

interface Lookups {
  chapters: Map<string, { id: string }>;
  subChapters: Map<string, { id: string; chapter_id: string }>; // key: chapterId|lowername
  programs: Map<string, string>;
  roles: Map<string, string>;
}

async function loadLookups(client: PoolClient): Promise<Lookups> {
  const chapters = await query<{ id: string; name: string }>("SELECT id, name FROM chapters", [], client);
  const subs = await query<{ id: string; name: string; chapter_id: string }>("SELECT id, name, chapter_id FROM sub_chapters", [], client);
  const programs = await query<{ id: string; name: string }>("SELECT id, name FROM programs WHERE NOT is_archived", [], client);
  const roles = await query<{ id: string; name: string }>("SELECT id, name FROM leadership_roles WHERE is_active", [], client);
  return {
    chapters: new Map(chapters.map((c) => [c.name.toLowerCase(), { id: c.id }])),
    subChapters: new Map(subs.map((s) => [`${s.chapter_id}|${s.name.toLowerCase()}`, { id: s.id, chapter_id: s.chapter_id }])),
    programs: new Map(programs.map((p) => [p.name.toLowerCase(), p.id])),
    roles: new Map(roles.map((r) => [r.name.toLowerCase(), r.id])),
  };
}

function resolveChapter(l: Lookups, name: string | null) {
  if (!name) throw new RowError("Main chapter is required");
  const ch = l.chapters.get(name.toLowerCase());
  if (!ch) throw new RowError(`Main chapter "${name}" does not exist`);
  return ch;
}

function resolveSub(l: Lookups, chapterId: string, name: string | null) {
  if (!name) return null;
  const s = l.subChapters.get(`${chapterId}|${name.toLowerCase()}`);
  if (!s) throw new RowError(`Sub-chapter "${name}" does not exist under this main chapter`);
  return s.id;
}

export interface ImportOptions {
  /** create sub-chapters named in volunteer rows that do not exist yet (needs chapter-level rights) */
  createMissingSubChapters?: boolean;
}

async function resolveOrCreateSub(
  client: PoolClient,
  user: SessionUser,
  l: Lookups,
  chapterId: string,
  name: string | null,
  city: string | null,
  opts: ImportOptions,
  warnings: string[],
): Promise<string | null> {
  if (!name) return null;
  const key = `${chapterId}|${name.toLowerCase()}`;
  const existing = l.subChapters.get(key);
  if (existing) return existing.id;
  if (!opts.createMissingSubChapters) throw new RowError(`Sub-chapter "${name}" does not exist under this main chapter`);
  if (!canManageChapter(user, chapterId)) throw new RowError(`Sub-chapter "${name}" does not exist and you cannot create sub-chapters in this chapter`);
  const row = await queryOne<{ id: string }>("INSERT INTO sub_chapters(chapter_id, name, city) VALUES ($1,$2,$3) RETURNING id", [chapterId, name, city], client);
  l.subChapters.set(key, { id: row!.id, chapter_id: chapterId });
  warnings.push(`New sub-chapter "${name}" created`);
  return row!.id;
}

function splitPhone(code: string | null, phone: string | null): { phone_code: string | null; phone: string | null } {
  if (!phone) return { phone_code: code, phone: null };
  let p = phone.replace(/^tel:/i, "").trim();
  let c = code;
  if (!c && p.startsWith("+")) {
    const m = p.match(/^\+(\d{1,4})[\s-]+(.+)$/);
    if (m) {
      c = `+${m[1]}`;
      p = m[2];
    } else {
      p = p.slice(1);
    }
  }
  return { phone_code: c, phone: p };
}

async function importVolunteer(client: PoolClient, user: SessionUser, raw: Record<string, unknown>, mode: ImportMode, l: Lookups, warnings: string[], opts: ImportOptions): Promise<"created" | "updated" | "skipped"> {
  const chapterName = text(raw.chapter);
  const ch = resolveChapter(l, chapterName);
  const subId = await resolveOrCreateSub(client, user, l, ch.id, text(raw.sub_chapter), text(raw.city), opts, warnings);
  if (!canManageUnit(user, ch.id, subId)) throw new RowError("You do not have permission to manage volunteers in this unit");

  const programNames = (text(raw.programs) || "").split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  const programIds: string[] = [];
  for (const n of programNames) {
    const id = l.programs.get(n.toLowerCase());
    if (id) programIds.push(id);
    else warnings.push(`Program "${n}" not found – skipped`);
  }
  const dobRaw = text(raw.date_of_birth);
  const dob = parseDateLoose(dobRaw);
  if (dobRaw && !dob) throw new RowError(`Date of birth "${dobRaw}" is not a valid date`);
  const startRaw = text(raw.start_date);
  const start = parseDateLoose(startRaw);
  if (startRaw && !start) throw new RowError(`Volunteer since "${startRaw}" is not a valid date or year`);
  const phone = splitPhone(text(raw.phone_code), text(raw.phone));

  const candidate = {
    full_name: text(raw.full_name) ?? "",
    email: text(raw.email),
    phone_code: phone.phone_code,
    phone: phone.phone,
    chapter_id: ch.id,
    sub_chapter_id: subId,
    city: text(raw.city),
    designation: text(raw.designation),
    profession: text(raw.profession),
    date_of_birth: dob,
    start_date: start,
    status: enumValue(raw.status, STATUS, "Status"),
    onboarding_status: enumValue(raw.onboarding_status, ONBOARDING, "Onboarding status"),
    skills: text(raw.skills),
    current_responsibilities: text(raw.current_responsibilities),
    notes: text(raw.notes),
    program_ids: programIds,
  };
  const parsed = volunteerSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new RowError(parsed.error.issues.map((i) => `${i.path.join(".") || "row"}: ${i.message}`).join("; "));
  }
  const data = parsed.data;
  if (data.date_of_birth && data.date_of_birth > new Date().toISOString().slice(0, 10)) throw new RowError("Date of birth is in the future");

  // Match existing record: volunteer ID first, then email.
  const code = text(raw.volunteer_code);
  let existing: { id: string; chapter_id: string; sub_chapter_id: string | null } | null = null;
  if (code) existing = await queryOne("SELECT id, chapter_id, sub_chapter_id FROM volunteers WHERE upper(volunteer_code) = upper($1)", [code], client);
  if (!existing && data.email) existing = await queryOne("SELECT id, chapter_id, sub_chapter_id FROM volunteers WHERE lower(email) = lower($1)", [data.email], client);

  let volunteerId: string;
  let outcome: "created" | "updated" | "skipped";
  if (existing) {
    if (mode === "create") {
      return "skipped";
    }
    if (!canManageUnit(user, existing.chapter_id, existing.sub_chapter_id)) throw new RowError("The matching existing volunteer belongs to a unit you cannot manage");
    // In update mode only provided (non-empty) cells overwrite existing values.
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (k === "program_ids") {
        if (programNames.length) patch.program_ids = v;
      } else if (k === "status" || k === "onboarding_status") {
        if (candidate[k as "status"] !== undefined) patch[k] = v;
      } else if (v !== null && v !== undefined && v !== "") patch[k] = v;
    }
    const chapterChanged = ch.id !== existing.chapter_id;
    const subChanged = chapterChanged ? subId !== existing.sub_chapter_id : subId !== null && subId !== existing.sub_chapter_id;
    if (chapterChanged || subChanged) {
      const leads = await queryOne<{ n: number }>("SELECT count(*) AS n FROM leadership_assignments WHERE volunteer_id = $1 AND status = 'active'", [existing.id], client);
      if (leads && leads.n > 0) throw new RowError("Volunteer holds active leadership roles; end them before moving to another unit");
      patch.chapter_id = ch.id;
      patch.sub_chapter_id = subId;
    } else {
      delete patch.chapter_id;
      delete patch.sub_chapter_id;
    }
    await updateVolunteerRow(client, user, existing.id, patch as Partial<VolunteerInput>);
    volunteerId = existing.id;
    outcome = "updated";
  } else {
    if (mode === "update") throw new RowError("No existing volunteer matches this Volunteer ID or email");
    const dups = await findDuplicates(data, null, client);
    if (dups.length) warnings.push(`Possible duplicate of ${dups.map((d) => `${d.volunteer_code} ${d.full_name} (${d.reason.toLowerCase()})`).join(", ")}`);
    const row = await insertVolunteer(client, user, data);
    volunteerId = row.id;
    outcome = "created";
  }

  const roleName = text(raw.leadership_role);
  if (roleName) {
    const roleId = l.roles.get(roleName.toLowerCase());
    if (!roleId) warnings.push(`Leadership role "${roleName}" not found – not assigned`);
    else {
      const already = await queryOne(
        "SELECT 1 FROM leadership_assignments WHERE volunteer_id = $1 AND role_id = $2 AND status = 'active'",
        [volunteerId, roleId],
        client,
      );
      if (!already) {
        const unitSub = subId;
        const problem = await checkAssignmentRulesTx(client, { volunteer_id: volunteerId, role_id: roleId, chapter_id: ch.id, sub_chapter_id: unitSub });
        if (problem) warnings.push(`Leadership not assigned: ${problem}`);
        else {
          await query(
            "INSERT INTO leadership_assignments(volunteer_id, role_id, chapter_id, sub_chapter_id, start_date, created_by) VALUES ($1,$2,$3,$4,COALESCE($5::date, current_date),$6)",
            [volunteerId, roleId, ch.id, unitSub, data.start_date, user.id],
            client,
          );
        }
      }
    }
  }
  return outcome;
}

// checkAssignmentRules uses the pool; within an import transaction new rows are only visible on the same client.
async function checkAssignmentRulesTx(client: PoolClient, input: { volunteer_id: string; role_id: string; chapter_id: string; sub_chapter_id: string | null }): Promise<string | null> {
  const role = await queryOne<{ name: string; level: string; max_active_per_unit: number | null }>("SELECT name, level, max_active_per_unit FROM leadership_roles WHERE id = $1", [input.role_id], client);
  if (!role) return "role not found";
  if (role.level === "chapter" && input.sub_chapter_id) return `"${role.name}" is a main-chapter role but the row has a sub-chapter`;
  if (role.level === "sub_chapter" && !input.sub_chapter_id) return `"${role.name}" needs a sub-chapter`;
  if (role.max_active_per_unit) {
    const c = await queryOne<{ n: number }>(
      "SELECT count(*) AS n FROM leadership_assignments WHERE role_id = $1 AND chapter_id = $2 AND sub_chapter_id IS NOT DISTINCT FROM $3::uuid AND status = 'active'",
      [input.role_id, input.chapter_id, input.sub_chapter_id],
      client,
    );
    if ((c?.n ?? 0) >= role.max_active_per_unit) return `this unit already has an active "${role.name}"`;
  }
  return null;
}

async function importChapter(client: PoolClient, user: SessionUser, raw: Record<string, unknown>, mode: ImportMode, l: Lookups, warnings: string[]) {
  if (!canManageReference(user)) throw new RowError("Only administrators can import main chapters");
  const name = text(raw.name);
  if (!name) throw new RowError("Main chapter name is required");
  const yearRaw = text(raw.established_year);
  const year = yearRaw ? Number(yearRaw) : null;
  if (yearRaw && (!Number.isInteger(year) || year! < 1900 || year! > 2100)) throw new RowError(`Year "${yearRaw}" is not valid`);
  const vals = [text(raw.email), text(raw.phone), text(raw.website), year, text(raw.description)];
  const existing = l.chapters.get(name.toLowerCase());
  if (existing) {
    if (mode === "create") return "skipped" as const;
    await query(
      `UPDATE chapters SET email = COALESCE($2, email), phone = COALESCE($3, phone), website = COALESCE($4, website),
              established_year = COALESCE($5, established_year), description = COALESCE($6, description) WHERE id = $1`,
      [existing.id, ...vals],
      client,
    );
    return "updated" as const;
  }
  if (mode === "update") throw new RowError(`Main chapter "${name}" does not exist`);
  const row = await queryOne<{ id: string }>(
    "INSERT INTO chapters(name, email, phone, website, established_year, description) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
    [name, ...vals],
    client,
  );
  l.chapters.set(name.toLowerCase(), { id: row!.id });
  return "created" as const;
}

async function importSubChapter(client: PoolClient, user: SessionUser, raw: Record<string, unknown>, mode: ImportMode, l: Lookups) {
  const ch = resolveChapter(l, text(raw.chapter));
  if (!canManageChapter(user, ch.id)) throw new RowError("You do not have permission to add sub-chapters to this main chapter");
  const name = text(raw.name);
  if (!name) throw new RowError("Sub-chapter name is required");
  const yearRaw = text(raw.established_year);
  const year = yearRaw ? Number(yearRaw) : null;
  if (yearRaw && (!Number.isInteger(year) || year! < 1900 || year! > 2100)) throw new RowError(`Year "${yearRaw}" is not valid`);
  const vals = [text(raw.city), text(raw.email), text(raw.phone), year, text(raw.description)];
  const key = `${ch.id}|${name.toLowerCase()}`;
  const existing = l.subChapters.get(key);
  if (existing) {
    if (mode === "create") return "skipped" as const;
    await query(
      `UPDATE sub_chapters SET city = COALESCE($2, city), email = COALESCE($3, email), phone = COALESCE($4, phone),
              established_year = COALESCE($5, established_year), description = COALESCE($6, description) WHERE id = $1`,
      [existing.id, ...vals],
      client,
    );
    return "updated" as const;
  }
  if (mode === "update") throw new RowError(`Sub-chapter "${name}" does not exist`);
  const row = await queryOne<{ id: string }>(
    "INSERT INTO sub_chapters(chapter_id, name, city, email, phone, established_year, description) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
    [ch.id, name, ...vals],
    client,
  );
  l.subChapters.set(key, { id: row!.id, chapter_id: ch.id });
  return "created" as const;
}

async function importLeadership(client: PoolClient, user: SessionUser, raw: Record<string, unknown>, l: Lookups) {
  const who = text(raw.volunteer);
  if (!who) throw new RowError("Volunteer email or ID is required");
  const v = await queryOne<{ id: string }>("SELECT id FROM volunteers WHERE lower(email) = lower($1) OR upper(volunteer_code) = upper($1)", [who], client);
  if (!v) throw new RowError(`No volunteer found for "${who}"`);
  const roleName = text(raw.role);
  const roleId = roleName ? l.roles.get(roleName.toLowerCase()) : undefined;
  if (!roleId) throw new RowError(`Leadership role "${roleName ?? ""}" does not exist`);
  const ch = resolveChapter(l, text(raw.chapter));
  const subId = resolveSub(l, ch.id, text(raw.sub_chapter));
  if (!canManageUnit(user, ch.id, subId)) throw new RowError("You do not have permission to assign leaders in this unit");
  const already = await queryOne(
    "SELECT 1 FROM leadership_assignments WHERE volunteer_id = $1 AND role_id = $2 AND chapter_id = $3 AND sub_chapter_id IS NOT DISTINCT FROM $4::uuid AND status = 'active'",
    [v.id, roleId, ch.id, subId],
    client,
  );
  if (already) return "skipped" as const;
  const problem = (await checkAssignmentRulesTx(client, { volunteer_id: v.id, role_id: roleId, chapter_id: ch.id, sub_chapter_id: subId })) ?? (await checkAssignmentRules({ volunteer_id: v.id, role_id: roleId, chapter_id: ch.id, sub_chapter_id: subId }));
  if (problem) throw new RowError(problem);
  const startRaw = text(raw.start_date);
  const start = parseDateLoose(startRaw);
  if (startRaw && !start) throw new RowError(`Start date "${startRaw}" is not valid`);
  await query(
    "INSERT INTO leadership_assignments(volunteer_id, role_id, chapter_id, sub_chapter_id, start_date, notes, created_by) VALUES ($1,$2,$3,$4,COALESCE($5::date, current_date),$6,$7)",
    [v.id, roleId, ch.id, subId, start, text(raw.notes), user.id],
    client,
  );
  return "created" as const;
}

/**
 * Processes a batch of mapped rows inside one transaction. Each row runs in a savepoint so a bad row
 * does not affect the others. With dryRun the whole transaction is rolled back (validation preview).
 */
export async function processImportBatch(
  client: PoolClient,
  user: SessionUser,
  entity: ImportEntity,
  mode: ImportMode,
  rows: { row: number; values: Record<string, unknown> }[],
  opts: ImportOptions = {},
): Promise<RowResult[]> {
  const l = await loadLookups(client);
  const results: RowResult[] = [];
  for (const r of rows) {
    const warnings: string[] = [];
    const values = r.values;
    // Unit columns are often pre-filled in templates; a row needs at least one other value to count.
    const hasData = Object.entries(values).some(([k, v]) => !UNIT_KEYS.has(k) && text(v));
    if (!hasData) {
      results.push({ row: r.row, status: "skipped", message: "Empty row" });
      continue;
    }
    await client.query("SAVEPOINT import_row");
    try {
      let status: "created" | "updated" | "skipped";
      if (entity === "volunteers") status = await importVolunteer(client, user, values, mode, l, warnings, opts);
      else if (entity === "chapters") status = await importChapter(client, user, values, mode, l, warnings);
      else if (entity === "sub_chapters") status = await importSubChapter(client, user, values, mode, l);
      else status = await importLeadership(client, user, values, l);
      await client.query("RELEASE SAVEPOINT import_row");
      results.push({
        row: r.row,
        status,
        message: status === "skipped" ? (entity === "leadership" ? "Already assigned" : "Already exists (create-only mode)") : undefined,
        warnings: warnings.length ? warnings : undefined,
      });
    } catch (err) {
      await client.query("ROLLBACK TO SAVEPOINT import_row");
      const e = err as { code?: string; message?: string; constraint?: string };
      let message = err instanceof RowError ? err.message : "Could not save this row";
      if (e.code === "23505") message = e.constraint?.includes("email") ? "Email already used by another volunteer" : "Duplicate record";
      else if (e.code === "23514") message = "A value is outside the allowed range";
      else if (!(err instanceof RowError)) console.error("[import] row failed", err);
      results.push({ row: r.row, status: "error", message, warnings: warnings.length ? warnings : undefined });
    }
  }
  return results;
}

export async function recordImportRun(
  user: SessionUser,
  run: { entity: ImportEntity; mode: ImportMode; fileName: string | null; results: RowResult[] },
) {
  const count = (s: RowResult["status"]) => run.results.filter((r) => r.status === s).length;
  await query(
    `INSERT INTO import_runs(user_id, entity, mode, file_name, total_rows, created_count, updated_count, skipped_count, error_count, errors)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      user.id,
      run.entity,
      run.mode,
      run.fileName,
      run.results.length,
      count("created"),
      count("updated"),
      count("skipped"),
      count("error"),
      JSON.stringify(run.results.filter((r) => r.status === "error").slice(0, 500)),
    ],
  );
  await audit(user, {
    action: "import",
    entityType: run.entity,
    summary: `Imported ${run.entity.replace("_", "-")} from ${run.fileName ?? "file"}: ${count("created")} created, ${count("updated")} updated, ${count("skipped")} skipped, ${count("error")} errors`,
  });
}
