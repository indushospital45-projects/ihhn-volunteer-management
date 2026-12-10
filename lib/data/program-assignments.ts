import "server-only";
import type { PoolClient } from "pg";
import { query, SqlBuilder, type Queryable } from "../db";
import { ApiError, forbidden } from "../api";
import { audit } from "../audit";
import { canAssignVolunteer, canViewContactDetails, canWrite, scopeSql, type SessionUser } from "../permissions";
import type { ProgramAssignmentInput } from "../validation";
import { workAreasByProgram, type WorkArea } from "./work-areas";
import { SUPPORT_AREAS_TEXT_SQL } from "./support-areas";

// Program team per work area (table program_assignments): program + volunteer + work area, optionally the lead of
// that work area. A volunteer can be in several work areas of one program; a work area can have many volunteers.
// Only work areas selected for the program can be used (a foreign key on program_work_areas).
// Visibility follows the usual scope: volunteers outside the user's Affiliation / Chapter are counted, never named.

/** Management roles a volunteer currently holds, e.g. "Chapter Lead – Toronto". */
export const ACTIVE_ROLES_SQL = (vol: string) => `(SELECT string_agg(r.name || ' – ' || COALESCE(ls.name, lc.name), ', ' ORDER BY r.sort_order)
    FROM leadership_assignments la JOIN leadership_roles r ON r.id = la.role_id
    JOIN chapters lc ON lc.id = la.chapter_id LEFT JOIN sub_chapters ls ON ls.id = la.sub_chapter_id
   WHERE la.volunteer_id = ${vol} AND la.status = 'active')`;

/** "Support area" text of a volunteer (alias v): every option they chose, "Other" with its description. */
const SUPPORT_AREA_SQL = SUPPORT_AREAS_TEXT_SQL;

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export interface AssignmentRow {
  id: string;
  program_id: string;
  work_area_id: string;
  work_area_name: string;
  volunteer_id: string;
  name: string;
  code: string;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  unit: string;
  support_area: string | null;
  /** null for users who may not see contact details */
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  roles: string | null;
  is_area_lead: boolean;
  notes: string | null;
  active: boolean;
}

export interface TeamArea extends WorkArea {
  /** assignments the user may see, area lead first */
  people: AssignmentRow[];
  /** assignments of volunteers outside the user's scope (counted only) */
  hidden: number;
}

export interface ProgramTeam {
  areas: TeamArea[];
  /** distinct visible volunteers */
  volunteers: number;
  /** distinct volunteers outside the user's scope */
  hiddenVolunteers: number;
}

/** Teams of several programs, grouped by the programs' selected work areas (in display order). */
export async function listProgramTeams(user: SessionUser, programIds: string[], client?: Queryable): Promise<Map<string, ProgramTeam>> {
  const out = new Map<string, ProgramTeam>();
  if (!programIds.length) return out;
  const areas = await workAreasByProgram(programIds, client);
  const b = new SqlBuilder();
  const visible = scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b));
  const contacts = canViewContactDetails(user);
  const rows = await query<AssignmentRow & { visible: boolean }>(
    `SELECT a.id, a.program_id, a.work_area_id, w.name AS work_area_name, v.id AS volunteer_id, v.full_name AS name,
            v.volunteer_code AS code, v.chapter_id, c.name AS chapter_name, v.sub_chapter_id, s.name AS sub_chapter_name,
            c.name || COALESCE(' / ' || s.name, '') AS unit, ${SUPPORT_AREA_SQL} AS support_area,
            ${contacts ? "v.email, v.phone_code, v.phone" : "NULL::text AS email, NULL::text AS phone_code, NULL::text AS phone"},
            ${ACTIVE_ROLES_SQL("v.id")} AS roles, a.is_area_lead, a.notes, (v.status = 'active') AS active,
            ${visible} AS visible
       FROM program_assignments a
       JOIN work_areas w ON w.id = a.work_area_id
       JOIN volunteers v ON v.id = a.volunteer_id
       JOIN chapters c ON c.id = v.chapter_id
       LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
      WHERE a.program_id = ANY(${b.p(programIds)}::uuid[])
      ORDER BY a.program_id, w.sort_order, lower(w.name), a.is_area_lead DESC, lower(v.full_name)`,
    b.params,
    client,
  );
  for (const pid of programIds) {
    const mine = rows.filter((r) => r.program_id === pid);
    const team: TeamArea[] = (areas.get(pid) ?? []).map((w) => ({
      ...w,
      people: mine.filter((r) => r.work_area_id === w.id && r.visible).map(({ visible: _v, ...r }) => r),
      hidden: mine.filter((r) => r.work_area_id === w.id && !r.visible).length,
    }));
    out.set(pid, {
      areas: team,
      volunteers: new Set(mine.filter((r) => r.visible).map((r) => r.volunteer_id)).size,
      hiddenVolunteers: new Set(mine.filter((r) => !r.visible).map((r) => r.volunteer_id)).size,
    });
  }
  return out;
}

export async function getProgramTeam(user: SessionUser, programId: string, client?: Queryable): Promise<ProgramTeam> {
  return (await listProgramTeams(user, [programId], client)).get(programId)!;
}

/** "12 volunteers across 5 work areas" (work areas that have at least one volunteer). */
export function teamSummary(team: ProgramTeam): string {
  const total = team.volunteers + team.hiddenVolunteers;
  const staffed = team.areas.filter((a) => a.people.length + a.hidden > 0).length;
  return `${total} volunteer${total === 1 ? "" : "s"} across ${staffed} work area${staffed === 1 ? "" : "s"}`;
}

/** Programs (and work areas) a volunteer is assigned to, for the volunteer profile. */
export async function programsForVolunteer(volunteerId: string): Promise<
  { program_id: string; program_name: string; is_archived: boolean; areas: { name: string; is_area_lead: boolean; notes: string | null }[] }[]
> {
  const rows = await query<{ program_id: string; program_name: string; is_archived: boolean; area: string; is_area_lead: boolean; notes: string | null }>(
    `SELECT p.id AS program_id, p.name AS program_name, p.is_archived, w.name AS area, a.is_area_lead, a.notes
       FROM program_assignments a JOIN programs p ON p.id = a.program_id JOIN work_areas w ON w.id = a.work_area_id
      WHERE a.volunteer_id = $1
      ORDER BY p.is_archived, lower(p.name), w.sort_order, lower(w.name)`,
    [volunteerId],
  );
  const out: Awaited<ReturnType<typeof programsForVolunteer>> = [];
  for (const r of rows) {
    let entry = out.find((e) => e.program_id === r.program_id);
    if (!entry) out.push((entry = { program_id: r.program_id, program_name: r.program_name, is_archived: r.is_archived, areas: [] }));
    entry.areas.push({ name: r.area, is_area_lead: r.is_area_lead, notes: r.notes });
  }
  return out;
}

/** "Annual Gala: Audio & sound management (area lead), General" per volunteer – for lists and exports. */
export const PROGRAM_AREAS_SQL = (vol: string) => `(SELECT string_agg(x.txt, '; ' ORDER BY x.pname) FROM (
    SELECT lower(p.name) AS pname, p.name || ': ' || string_agg(w.name || CASE WHEN a.is_area_lead THEN ' (area lead)' ELSE '' END, ', ' ORDER BY w.sort_order, lower(w.name)) AS txt
      FROM program_assignments a JOIN programs p ON p.id = a.program_id JOIN work_areas w ON w.id = a.work_area_id
     WHERE a.volunteer_id = ${vol} AND NOT p.is_archived
     GROUP BY p.id, p.name) x)`;

// ---------------------------------------------------------------------------
// Picker
// ---------------------------------------------------------------------------

export interface AssignmentOption {
  id: string;
  name: string;
  code: string;
  unit: string;
  support_area: string | null;
  roles: string | null;
}

/**
 * Active volunteers the user may assign. Administrators: everyone. Affiliation / Chapter Leads: only their own
 * Affiliation / Chapter. Viewers: no one.
 */
export async function assignmentOptions(user: SessionUser): Promise<AssignmentOption[]> {
  if (!canWrite(user)) return [];
  const b = new SqlBuilder();
  b.where("v.status = 'active'");
  b.where("c.is_active");
  b.where("(s.id IS NULL OR s.is_active)");
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  const rows = await query<AssignmentOption & { chapter_id: string; sub_chapter_id: string | null }>(
    `SELECT v.id, v.full_name AS name, v.volunteer_code AS code, c.name || COALESCE(' / ' || s.name, '') AS unit,
            ${SUPPORT_AREA_SQL} AS support_area, ${ACTIVE_ROLES_SQL("v.id")} AS roles, v.chapter_id, v.sub_chapter_id
       FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
       ${b.whereSql()} ORDER BY v.full_name LIMIT 5000`,
    b.params,
  );
  // read scope and assign scope differ for some roles: only offer volunteers the user can actually assign
  return rows.filter((r) => canAssignVolunteer(user, r.chapter_id, r.sub_chapter_id)).map(({ chapter_id: _c, sub_chapter_id: _s, ...r }) => r);
}

export interface AssignmentValue {
  work_area_id: string;
  volunteer_id: string;
  is_area_lead: boolean;
  notes: string;
}

/** A visible assignment the user may not change (volunteer outside their Affiliation / Chapter). */
export interface ReadOnlyAssignment {
  work_area_id: string;
  volunteer_id: string;
  name: string;
  unit: string;
  is_area_lead: boolean;
}

/** Splits a program's team into what this user may change (editor value) and what is shown read-only. */
export async function teamEditorProps(user: SessionUser, programId: string) {
  const team = await getProgramTeam(user, programId);
  const people = team.areas.flatMap((a) => a.people.map((p) => ({ ...p, editable: canAssignVolunteer(user, p.chapter_id, p.sub_chapter_id) })));
  return {
    initial: people.filter((p) => p.editable).map((p) => ({ work_area_id: p.work_area_id, volunteer_id: p.volunteer_id, is_area_lead: p.is_area_lead, notes: p.notes ?? "" })),
    readOnly: people
      .filter((p) => !p.editable)
      .map((p) => ({ work_area_id: p.work_area_id, volunteer_id: p.volunteer_id, name: p.name, unit: p.unit, is_area_lead: p.is_area_lead })),
    hiddenByArea: Object.fromEntries(team.areas.filter((a) => a.hidden > 0).map((a) => [a.id, a.hidden])),
    // labels for assigned volunteers who are no longer in the picker (e.g. now inactive)
    labels: Object.fromEntries(
      people.filter((p) => p.editable).map((p) => [p.volunteer_id, { name: p.active ? p.name : `${p.name} (inactive)`, detail: `${p.code} · ${p.unit}`, support_area: p.support_area }]),
    ),
  };
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

interface Existing {
  id: string;
  work_area_id: string;
  work_area_name: string;
  volunteer_id: string;
  full_name: string;
  chapter_id: string;
  sub_chapter_id: string | null;
  is_area_lead: boolean;
  notes: string | null;
}

/**
 * Makes the program's assignments match `desired`, but only for volunteers the user may assign: assignments of
 * volunteers outside the user's Affiliation / Chapter are never added, removed or changed. Every assignment
 * added, changed or removed gets its own audit entry. Run inside transaction(), after the program's work areas
 * have been saved (only selected work areas can be used).
 */
export async function syncAssignments(
  client: PoolClient,
  user: SessionUser,
  opts: { programId: string; programName: string; desired: ProgramAssignmentInput[] },
): Promise<{ added: number; removed: number; changed: number; summary: string | null }> {
  const { programId } = opts;
  const existing = (
    await client.query<Existing>(
      `SELECT a.id, a.work_area_id, w.name AS work_area_name, a.volunteer_id, v.full_name, v.chapter_id, v.sub_chapter_id, a.is_area_lead, a.notes
         FROM program_assignments a JOIN work_areas w ON w.id = a.work_area_id JOIN volunteers v ON v.id = a.volunteer_id
        WHERE a.program_id = $1 FOR UPDATE OF a`,
      [programId],
    )
  ).rows;
  const key = (area: string, vol: string) => `${area}:${vol}`;
  const before = new Map(existing.map((e) => [key(e.work_area_id, e.volunteer_id), e]));
  const wanted = new Map(opts.desired.map((d) => [key(d.work_area_id, d.volunteer_id), { ...d, notes: d.notes?.trim() || null }]));
  const editable = (e: { chapter_id: string; sub_chapter_id: string | null }) => canAssignVolunteer(user, e.chapter_id, e.sub_chapter_id);

  // only the program's selected work areas can be used
  const areas = new Map(
    (await client.query<{ id: string; name: string }>("SELECT w.id, w.name FROM program_work_areas pw JOIN work_areas w ON w.id = pw.work_area_id WHERE pw.program_id = $1", [programId])).rows.map((r) => [r.id, r.name]),
  );
  for (const d of wanted.values()) {
    if (!areas.has(d.work_area_id)) throw new ApiError(422, "Volunteers can only be assigned to work areas selected for this program.", { assignments: "Work area not selected" });
  }
  // one lead per work area: the lead may be someone this user cannot change (outside their unit), who stays lead
  for (const d of wanted.values()) {
    if (!d.is_area_lead) continue;
    const other = existing.find((e) => e.is_area_lead && !editable(e) && e.work_area_id === d.work_area_id && e.volunteer_id !== d.volunteer_id);
    if (other) {
      throw new ApiError(409, `${other.full_name} is already the area lead of ${other.work_area_name}. A work area has only one lead.`, { assignments: "One lead per work area" });
    }
  }
  const newIds = Array.from(new Set(Array.from(wanted.values()).filter((d) => !before.has(key(d.work_area_id, d.volunteer_id))).map((d) => d.volunteer_id)));
  const people = new Map(
    (
      await client.query<{ id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null; status: string }>(
        "SELECT id, full_name, chapter_id, sub_chapter_id, status FROM volunteers WHERE id = ANY($1::uuid[])",
        [newIds],
      )
    ).rows.map((r) => [r.id, r]),
  );

  const entries: { action: string; summary: string; chapterId: string; subChapterId: string | null; changes: Record<string, unknown> }[] = [];
  const counts = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
  const on = `on the ${opts.programName} program`;
  const lead = (yes: boolean) => (yes ? " (area lead)" : "");

  // 1. removals (only volunteers the user may assign)
  for (const [k, e] of before) {
    if (wanted.has(k) || !editable(e)) continue;
    await client.query("DELETE FROM program_assignments WHERE id = $1", [e.id]);
    counts.removed.push(`${e.full_name} (${e.work_area_name})`);
    entries.push({
      action: "unassign",
      summary: `Removed ${e.full_name} from ${e.work_area_name} ${on}`,
      chapterId: e.chapter_id,
      subChapterId: e.sub_chapter_id,
      changes: { volunteer_id: e.volunteer_id, work_area_id: e.work_area_id },
    });
  }

  // 2. changes to existing assignments: leads that are cleared first, so a new lead never clashes with the old one
  const updates = Array.from(wanted.entries())
    .filter(([k, d]) => {
      const e = before.get(k);
      return e && (e.is_area_lead !== d.is_area_lead || (e.notes ?? null) !== d.notes);
    })
    .sort(([, a], [, b]) => Number(a.is_area_lead) - Number(b.is_area_lead));
  for (const [k, d] of updates) {
    const e = before.get(k)!;
    if (!editable(e)) throw forbidden(`You can only change assignments of volunteers in your own affiliation or chapter (${e.full_name}).`);
    await client.query("UPDATE program_assignments SET is_area_lead = $2, notes = $3 WHERE id = $1", [e.id, d.is_area_lead, d.notes]);
    counts.changed.push(`${e.full_name} (${e.work_area_name})`);
    const what = [
      e.is_area_lead !== d.is_area_lead ? (d.is_area_lead ? "made area lead" : "no longer area lead") : null,
      (e.notes ?? null) !== d.notes ? "notes changed" : null,
    ].filter(Boolean);
    entries.push({
      action: "update",
      summary: `Changed ${e.full_name}'s assignment to ${e.work_area_name} ${on}: ${what.join(", ")}`,
      chapterId: e.chapter_id,
      subChapterId: e.sub_chapter_id,
      changes: { volunteer_id: e.volunteer_id, work_area_id: e.work_area_id, is_area_lead: { from: e.is_area_lead, to: d.is_area_lead }, notes: { from: e.notes, to: d.notes } },
    });
  }

  // 3. new assignments
  for (const [k, d] of wanted) {
    if (before.has(k)) continue;
    const v = people.get(d.volunteer_id);
    if (!v) throw new ApiError(422, "One of the selected volunteers no longer exists.", { assignments: "Not found" });
    if (!editable(v)) throw forbidden(`You can only assign volunteers in your own affiliation or chapter (${v.full_name}).`);
    if (v.status !== "active") throw new ApiError(422, `${v.full_name} is not an active volunteer and cannot be assigned.`, { assignments: "Inactive volunteer" });
    await client.query(
      "INSERT INTO program_assignments (program_id, volunteer_id, work_area_id, is_area_lead, notes, created_by) VALUES ($1,$2,$3,$4,$5,$6)",
      [programId, d.volunteer_id, d.work_area_id, d.is_area_lead, d.notes, user.id],
    );
    const area = areas.get(d.work_area_id)!;
    counts.added.push(`${v.full_name} (${area})`);
    entries.push({
      action: "assign",
      summary: `Assigned ${v.full_name} to ${area}${lead(d.is_area_lead)} ${on}`,
      chapterId: v.chapter_id,
      subChapterId: v.sub_chapter_id,
      changes: { volunteer_id: d.volunteer_id, work_area_id: d.work_area_id, is_area_lead: d.is_area_lead, notes: d.notes },
    });
  }

  for (const e of entries) {
    await audit(user, { action: e.action, entityType: "program", entityId: programId, chapterId: e.chapterId, subChapterId: e.subChapterId, summary: e.summary, changes: e.changes }, client);
  }
  const parts = [
    counts.added.length && `added ${counts.added.join(", ")}`,
    counts.removed.length && `removed ${counts.removed.join(", ")}`,
    counts.changed.length && `changed ${counts.changed.join(", ")}`,
  ].filter(Boolean);
  return { added: counts.added.length, removed: counts.removed.length, changed: counts.changed.length, summary: parts.length ? parts.join("; ") : null };
}

/**
 * The "General" work area (created when missing), selected on the program. Used when a volunteer is added to a
 * program without a specific work area (imports).
 */
export async function ensureGeneralArea(client: PoolClient, programId: string): Promise<string> {
  let id = (await client.query<{ id: string }>("SELECT id FROM work_areas WHERE lower(name) = 'general'")).rows[0]?.id;
  if (!id) {
    id = (await client.query<{ id: string }>("INSERT INTO work_areas (name, sort_order) VALUES ('General', 5) ON CONFLICT DO NOTHING RETURNING id")).rows[0]?.id;
    id ??= (await client.query<{ id: string }>("SELECT id FROM work_areas WHERE lower(name) = 'general'")).rows[0].id;
  }
  await client.query("INSERT INTO program_work_areas (program_id, work_area_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [programId, id]);
  return id;
}

/** Work areas staffed (with at least one active volunteer) out of the program's selected work areas. */
export async function programStaffing(programIds: string[]): Promise<Map<string, { staffed: number; total: number }>> {
  const out = new Map<string, { staffed: number; total: number }>();
  if (!programIds.length) return out;
  const rows = await query<{ program_id: string; total: number; staffed: number }>(
    `SELECT pw.program_id, count(*)::int AS total,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM program_assignments a JOIN volunteers v ON v.id = a.volunteer_id
                                            WHERE a.program_id = pw.program_id AND a.work_area_id = pw.work_area_id AND v.status = 'active'))::int AS staffed
       FROM program_work_areas pw WHERE pw.program_id = ANY($1::uuid[]) GROUP BY pw.program_id`,
    [programIds],
  );
  for (const r of rows) out.set(r.program_id, { staffed: r.staffed, total: r.total });
  return out;
}

/**
 * Volunteers assigned to each work area of a program, limited to `taggable` (the people the user may tag on a plan
 * activity): suggested when an activity of that work area is added or edited.
 */
export function areaTeamsFor(team: ProgramTeam, taggable: Set<string>): Record<string, { id: string; name: string; unit: string; is_area_lead: boolean }[]> {
  return Object.fromEntries(
    team.areas.map((a) => [
      a.id,
      a.people.filter((p) => p.active && taggable.has(p.volunteer_id)).map((p) => ({ id: p.volunteer_id, name: p.name, unit: p.unit, is_area_lead: p.is_area_lead })),
    ]),
  );
}
