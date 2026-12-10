import "server-only";
import type { PoolClient } from "pg";
import { query, SqlBuilder } from "../db";
import { ApiError, forbidden } from "../api";
import { audit } from "../audit";
import { canManageUnit, canReadUnit, canWrite, scopeSql, type SessionUser } from "../permissions";
import { formatDate } from "../format";
import type { EventTagInput } from "../validation";
import { ratingColumns, type RatingSummary } from "./rating-sql";

// Event tagging: which volunteers helped at which events (table event_volunteers).
// Visibility follows the usual scope: an event is visible when its Affiliation / Chapter is in the user's scope,
// a volunteer when theirs is. Tags the user cannot see are counted but never named, and never changed.

/** "Annual Gala – 12 Mar 2026 – Houston" (name, date, Chapter). */
export function eventLabel(name: string, date: string | null, chapter: string): string {
  return `${name} – ${date ? formatDate(date) : "No date"} – ${chapter}`;
}

/** SQL condition: the event (alias e) is in the user's scope. */
const eventScope = (user: SessionUser, b: SqlBuilder) => scopeSql(user, "e.chapter_id", "e.sub_chapter_id", b.p.bind(b));

// ---------------------------------------------------------------------------
// Options (pickers and the Volunteers "Event" filter)
// ---------------------------------------------------------------------------

export interface EventOption {
  id: string;
  /** "Annual Gala – 12 Mar 2026 – Houston" */
  label: string;
  event_name: string;
  event_date: string | null;
  sub_chapter_name: string;
  chapter_name: string;
}

/**
 * Every event the user may see (their Affiliation / Chapter scope; administrators: all), past and upcoming, newest
 * first. Same scope as the Events page, so the counts match. No date, status or chosen-chapter filter.
 */
export async function eventOptions(user: SessionUser): Promise<EventOption[]> {
  const b = new SqlBuilder();
  b.where(eventScope(user, b));
  const rows = await query<Omit<EventOption, "label">>(
    `SELECT e.id, e.event_name, e.event_date, s.name AS sub_chapter_name, c.name AS chapter_name
       FROM events e JOIN sub_chapters s ON s.id = e.sub_chapter_id JOIN chapters c ON c.id = e.chapter_id
       ${b.whereSql()}
      ORDER BY e.event_date DESC NULLS LAST, lower(e.event_name), e.id LIMIT 20000`,
    b.params,
  );
  return rows.map((r) => ({ ...r, label: eventLabel(r.event_name, r.event_date, r.sub_chapter_name) }));
}

export interface VolunteerTagOption {
  id: string;
  name: string;
  code: string;
  unit: string;
  status: string;
}

/**
 * Volunteers the user may tag on an event (any status: events are often recorded afterwards), excluding the ones
 * already tagged. Administrators: everyone. Leads: their own Affiliation / Chapter. Viewers: no one.
 */
export async function volunteerTagOptions(user: SessionUser, eventId: string): Promise<VolunteerTagOption[]> {
  if (!canWrite(user)) return [];
  const b = new SqlBuilder();
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  b.where(`NOT EXISTS (SELECT 1 FROM event_volunteers ev WHERE ev.volunteer_id = v.id AND ev.event_id = ${b.p(eventId)})`);
  const rows = await query<VolunteerTagOption & { chapter_id: string; sub_chapter_id: string | null }>(
    `SELECT v.id, v.full_name AS name, v.volunteer_code AS code, v.status, v.chapter_id, v.sub_chapter_id,
            c.name || COALESCE(' / ' || s.name, '') AS unit
       FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
       ${b.whereSql()} ORDER BY (v.status = 'inactive'), v.full_name LIMIT 5000`,
    b.params,
  );
  // read scope and manage scope differ for some roles: only offer volunteers the user can actually change
  return rows.filter((r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)).map(({ chapter_id: _c, sub_chapter_id: _s, ...r }) => r);
}

// ---------------------------------------------------------------------------
// Reading tags
// ---------------------------------------------------------------------------

export interface VolunteerEventRow {
  event_id: string;
  event_name: string;
  event_date: string | null;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string;
  sub_chapter_name: string;
  role_at_event: string | null;
  label: string;
}

/** Events a volunteer is tagged on (newest first). Events outside the user's scope are only counted. */
export async function eventsForVolunteer(user: SessionUser, volunteerId: string): Promise<{ events: VolunteerEventRow[]; hidden: number }> {
  const b = new SqlBuilder();
  const visible = eventScope(user, b);
  const rows = await query<Omit<VolunteerEventRow, "label"> & { visible: boolean }>(
    `SELECT e.id AS event_id, e.event_name, e.event_date, e.chapter_id, c.name AS chapter_name,
            e.sub_chapter_id, s.name AS sub_chapter_name, ev.role_at_event, ${visible} AS visible
       FROM event_volunteers ev
       JOIN events e ON e.id = ev.event_id
       JOIN chapters c ON c.id = e.chapter_id
       JOIN sub_chapters s ON s.id = e.sub_chapter_id
      WHERE ev.volunteer_id = ${b.p(volunteerId)}
      ORDER BY e.event_date DESC NULLS LAST, lower(e.event_name)`,
    b.params,
  );
  const events = rows.filter((r) => r.visible).map(({ visible: _v, ...r }) => ({ ...r, label: eventLabel(r.event_name, r.event_date, r.sub_chapter_name) }));
  return { events, hidden: rows.length - events.length };
}

export interface EventVolunteerRow extends RatingSummary {
  volunteer_id: string;
  full_name: string;
  volunteer_code: string;
  status: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string | null;
  sub_chapter_name: string | null;
  role_at_event: string | null;
  created_at: string;
}

/** Volunteers tagged on an event. Volunteers outside the user's scope are only counted. */
export async function volunteersForEvent(user: SessionUser, eventId: string): Promise<{ people: EventVolunteerRow[]; hidden: number }> {
  const b = new SqlBuilder();
  const visible = scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b));
  const rows = await query<EventVolunteerRow & { visible: boolean }>(
    `SELECT v.id AS volunteer_id, v.full_name, v.volunteer_code, v.status, v.email, v.phone_code, v.phone,
            v.chapter_id, c.name AS chapter_name, v.sub_chapter_id, s.name AS sub_chapter_name,
            ev.role_at_event, ev.created_at, ${ratingColumns(user)}, ${visible} AS visible
       FROM event_volunteers ev
       JOIN volunteers v ON v.id = ev.volunteer_id
       JOIN chapters c ON c.id = v.chapter_id
       LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
      WHERE ev.event_id = ${b.p(eventId)}
      ORDER BY lower(v.full_name)`,
    b.params,
  );
  const people = rows.filter((r) => r.visible).map(({ visible: _v, ...r }) => r);
  return { people, hidden: rows.length - people.length };
}

/** "Annual Gala (2026-03-12), Spring Fun Run (2026-04-02)" per volunteer – events in the user's scope (exports). */
export async function eventNamesByVolunteer(user: SessionUser, volunteerIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!volunteerIds.length) return out;
  const b = new SqlBuilder();
  b.where(`ev.volunteer_id = ANY(${b.p(volunteerIds)}::uuid[])`);
  b.where(eventScope(user, b));
  const rows = await query<{ volunteer_id: string; events: string }>(
    `SELECT ev.volunteer_id,
            string_agg(e.event_name || COALESCE(' (' || to_char(e.event_date, 'YYYY-MM-DD') || ')', ''), ', '
                       ORDER BY e.event_date DESC NULLS LAST, lower(e.event_name)) AS events
       FROM event_volunteers ev JOIN events e ON e.id = ev.event_id
       ${b.whereSql()} GROUP BY ev.volunteer_id`,
    b.params,
  );
  for (const r of rows) out.set(r.volunteer_id, r.events);
  return out;
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

interface EventInfo {
  id: string;
  event_name: string;
  event_date: string | null;
  chapter_id: string;
  sub_chapter_id: string;
}

const short = (e: EventInfo) => `${e.event_name}${e.event_date ? ` (${formatDate(e.event_date)})` : ""}`;

interface TagAudit {
  action: "tag" | "untag" | "update";
  summary: string;
  event: EventInfo;
  role: string | null;
}

/** Audit entries are written on the volunteer (their unit's scope) and carry the event id for the event's history. */
async function writeAudit(client: PoolClient, user: SessionUser, v: { id: string; chapter_id: string; sub_chapter_id: string | null }, entries: TagAudit[]) {
  for (const e of entries) {
    await audit(
      user,
      {
        action: e.action,
        entityType: "volunteer",
        entityId: v.id,
        chapterId: v.chapter_id,
        subChapterId: v.sub_chapter_id,
        summary: e.summary,
        changes: { event_id: e.event.id, event_name: e.event.event_name, event_date: e.event.event_date, role_at_event: e.role },
      },
      client,
    );
  }
}

/**
 * Makes a volunteer's event tags match `desired` (volunteer form). Every desired event must exist and be within the
 * user's scope. Tags on events outside the user's scope are never removed or changed. Each tag added, removed or
 * given a different role gets its own audit entry. The caller checks that the user may edit the volunteer.
 * Run inside transaction().
 */
export async function syncVolunteerEvents(
  client: PoolClient,
  user: SessionUser,
  opts: { volunteer: { id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null }; desired: EventTagInput[] },
): Promise<{ added: number; removed: number; changed: number }> {
  const v = opts.volunteer;
  const existing = (
    await client.query<{ event_id: string; role_at_event: string | null }>(
      "SELECT event_id, role_at_event FROM event_volunteers WHERE volunteer_id = $1 FOR UPDATE",
      [v.id],
    )
  ).rows;
  const before = new Map(existing.map((e) => [e.event_id, e.role_at_event]));
  const wanted = new Map(opts.desired.map((d) => [d.event_id, d.role_at_event?.trim() || null]));
  const ids = Array.from(new Set([...before.keys(), ...wanted.keys()]));
  const events = new Map(
    (
      await client.query<EventInfo>("SELECT id, event_name, event_date, chapter_id, sub_chapter_id FROM events WHERE id = ANY($1::uuid[])", [ids])
    ).rows.map((r) => [r.id, r]),
  );

  // validate first, so nothing is written when one event is wrong
  for (const id of wanted.keys()) {
    const e = events.get(id);
    if (!e) throw new ApiError(422, "One of the selected events no longer exists. Reload the page and try again.", { events: "Event not found" });
    if (!before.has(id) && !canReadUnit(user, e.chapter_id, e.sub_chapter_id)) {
      throw forbidden(`You can only tag events of your own affiliation or chapter (${e.event_name}).`);
    }
  }

  const entries: TagAudit[] = [];
  let added = 0;
  let removed = 0;
  let changed = 0;
  for (const [eid, role] of before) {
    if (wanted.has(eid)) continue;
    const e = events.get(eid);
    if (!e || !canReadUnit(user, e.chapter_id, e.sub_chapter_id)) continue; // outside the user's scope: kept
    await client.query("DELETE FROM event_volunteers WHERE event_id = $1 AND volunteer_id = $2", [eid, v.id]);
    removed++;
    entries.push({ action: "untag", event: e, role, summary: `Removed ${v.full_name}${role ? ` (${role})` : ""} from event ${short(e)}` });
  }
  for (const [eid, role] of wanted) {
    const e = events.get(eid)!;
    if (!before.has(eid)) {
      await client.query("INSERT INTO event_volunteers (event_id, volunteer_id, role_at_event, created_by) VALUES ($1,$2,$3,$4)", [eid, v.id, role, user.id]);
      added++;
      entries.push({ action: "tag", event: e, role, summary: `Tagged ${v.full_name} on event ${short(e)}${role ? ` as ${role}` : ""}` });
    } else if ((before.get(eid) ?? null) !== role) {
      if (!canReadUnit(user, e.chapter_id, e.sub_chapter_id)) continue; // a hidden tag is never changed
      await client.query("UPDATE event_volunteers SET role_at_event = $3 WHERE event_id = $1 AND volunteer_id = $2", [eid, v.id, role]);
      changed++;
      entries.push({
        action: "update",
        event: e,
        role,
        summary: `Changed ${v.full_name}'s role at event ${short(e)} from ${before.get(eid) ?? "(none)"} to ${role ?? "(none)"}`,
      });
    }
  }
  await writeAudit(client, user, v, entries);
  return { added, removed, changed };
}

/**
 * Tags several volunteers on one event ("Add volunteers" on the event page). Each volunteer must exist and be in a
 * unit the user manages. Volunteers already tagged keep their tag; a role given for them replaces the old role.
 * The caller checks that the user can see the event. Run inside transaction().
 */
export async function addVolunteersToEvent(
  client: PoolClient,
  user: SessionUser,
  event: EventInfo,
  items: { volunteer_id: string; role_at_event: string | null }[],
): Promise<{ added: number; changed: number }> {
  const ids = items.map((i) => i.volunteer_id);
  const vols = new Map(
    (
      await client.query<{ id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null }>(
        "SELECT id, full_name, chapter_id, sub_chapter_id FROM volunteers WHERE id = ANY($1::uuid[])",
        [ids],
      )
    ).rows.map((r) => [r.id, r]),
  );
  for (const i of items) {
    const v = vols.get(i.volunteer_id);
    if (!v) throw new ApiError(422, "One of the selected volunteers no longer exists. Reload the page and try again.", { volunteers: "Not found" });
    if (!canManageUnit(user, v.chapter_id, v.sub_chapter_id)) throw forbidden(`You can only tag volunteers of your own affiliation or chapter (${v.full_name}).`);
  }
  const existing = new Map(
    (
      await client.query<{ volunteer_id: string; role_at_event: string | null }>(
        "SELECT volunteer_id, role_at_event FROM event_volunteers WHERE event_id = $1 AND volunteer_id = ANY($2::uuid[]) FOR UPDATE",
        [event.id, ids],
      )
    ).rows.map((r) => [r.volunteer_id, r.role_at_event]),
  );
  let added = 0;
  let changed = 0;
  for (const i of items) {
    const v = vols.get(i.volunteer_id)!;
    const role = i.role_at_event?.trim() || null;
    if (!existing.has(v.id)) {
      await client.query("INSERT INTO event_volunteers (event_id, volunteer_id, role_at_event, created_by) VALUES ($1,$2,$3,$4)", [event.id, v.id, role, user.id]);
      added++;
      await writeAudit(client, user, v, [{ action: "tag", event, role, summary: `Tagged ${v.full_name} on event ${short(event)}${role ? ` as ${role}` : ""}` }]);
    } else if (role && existing.get(v.id) !== role) {
      await client.query("UPDATE event_volunteers SET role_at_event = $3 WHERE event_id = $1 AND volunteer_id = $2", [event.id, v.id, role]);
      changed++;
      await writeAudit(client, user, v, [
        { action: "update", event, role, summary: `Changed ${v.full_name}'s role at event ${short(event)} from ${existing.get(v.id) ?? "(none)"} to ${role}` },
      ]);
    }
  }
  return { added, changed };
}

/** Removes one volunteer's tag from an event (event page). The user must manage the volunteer's unit. */
export async function removeVolunteerFromEvent(client: PoolClient, user: SessionUser, event: EventInfo, volunteerId: string): Promise<boolean> {
  const v = (
    await client.query<{ id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null }>(
      "SELECT id, full_name, chapter_id, sub_chapter_id FROM volunteers WHERE id = $1",
      [volunteerId],
    )
  ).rows[0];
  if (!v) return false;
  if (!canManageUnit(user, v.chapter_id, v.sub_chapter_id)) throw forbidden("You can only remove volunteers of your own affiliation or chapter.");
  const { rows } = await client.query<{ role_at_event: string | null }>(
    "DELETE FROM event_volunteers WHERE event_id = $1 AND volunteer_id = $2 RETURNING role_at_event",
    [event.id, v.id],
  );
  if (!rows.length) return false;
  const role = rows[0].role_at_event;
  await writeAudit(client, user, v, [{ action: "untag", event, role, summary: `Removed ${v.full_name}${role ? ` (${role})` : ""} from event ${short(event)}` }]);
  return true;
}

/**
 * Import ("Events" column): tags a volunteer on events, only adding tags; existing tags and their roles are kept.
 * The caller has matched the events within the row's unit and the user's scope. Each new tag is audited.
 */
export async function tagVolunteerOnEvents(client: PoolClient, user: SessionUser, volunteerId: string, eventIds: string[]): Promise<number> {
  if (!eventIds.length) return 0;
  const { rows } = await client.query<{ event_id: string }>(
    `INSERT INTO event_volunteers (event_id, volunteer_id, created_by)
     SELECT unnest($2::uuid[]), $1, $3 ON CONFLICT (event_id, volunteer_id) DO NOTHING RETURNING event_id`,
    [volunteerId, eventIds, user.id],
  );
  if (!rows.length) return 0;
  const v = (
    await client.query<{ id: string; full_name: string; chapter_id: string; sub_chapter_id: string | null }>(
      "SELECT id, full_name, chapter_id, sub_chapter_id FROM volunteers WHERE id = $1",
      [volunteerId],
    )
  ).rows[0];
  const events = (
    await client.query<EventInfo>("SELECT id, event_name, event_date, chapter_id, sub_chapter_id FROM events WHERE id = ANY($1::uuid[])", [rows.map((r) => r.event_id)])
  ).rows;
  await writeAudit(
    client,
    user,
    v,
    events.map((e) => ({ action: "tag" as const, event: e, role: null, summary: `Tagged ${v.full_name} on event ${short(e)} (import)` })),
  );
  return rows.length;
}

/** Loads an event for tagging and checks that the user can see it. */
export async function loadEventForTagging(client: PoolClient, user: SessionUser, eventId: string): Promise<EventInfo | null> {
  const e = (await client.query<EventInfo>("SELECT id, event_name, event_date, chapter_id, sub_chapter_id FROM events WHERE id = $1", [eventId])).rows[0];
  if (!e || !canReadUnit(user, e.chapter_id, e.sub_chapter_id)) return null;
  return e;
}
