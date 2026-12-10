import "server-only";
import type { PoolClient } from "pg";
import { query, queryOne, SqlBuilder } from "../db";
import { canViewAdminNotes, scopeSql, type SessionUser } from "../permissions";
import type { EventSponsorInput, TicketCategoryInput } from "../validation";

export interface EventFilters {
  q?: string | null;
  /** affiliation */
  chapterId?: string | null;
  /** chapter (sub_chapters) */
  subChapterId?: string | null;
  /** event date range */
  from?: string | null;
  to?: string | null;
}

export interface TicketCategory {
  id: string;
  event_id: string;
  name: string;
  price: number;
  quantity_available: number | null;
  quantity_sold: number;
  /** price × sold */
  total: number;
  sort_order: number;
}

/** One sponsor of an event (table event_sponsors). */
export interface EventSponsor {
  id: string;
  event_id: string;
  category: string;
  sponsor_name: string;
  /** in the event's currency; null = no amount (e.g. In-kind) */
  amount: number | null;
  notes: string | null;
  sort_order: number;
}

export interface EventRow {
  id: string;
  chapter_id: string;
  chapter_name: string;
  sub_chapter_id: string;
  sub_chapter_name: string;
  event_name: string;
  event_date: string | null;
  venue: string | null;
  currency: string;
  celebrity_guests: string | null;
  venue_capacity: number | null;
  total_attended: number | null;
  amount_pledged: number | null;
  funds_collected: number | null;
  funds_collected_as_of: string | null;
  /** null for Viewer / read-only users */
  admin_notes: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  // ---- calculated from the ticket categories ----
  ticket_categories_count: number;
  /** "Amount Received from Tickets": sum of price × sold */
  ticket_revenue: number;
  tickets_sold: number;
  /** sum of the categories that have a number available; null when none has one */
  tickets_available: number | null;
  /** "General USD 50.00 · VIP USD 150.00" style summary */
  ticket_prices: string | null;
  // ---- calculated from the sponsors ----
  sponsors_count: number;
  /** "Total sponsorship": sum of the sponsor amounts (event currency) */
  total_sponsorship: number;
}

/** Adds event filter conditions (alias e). Always restricted to the user's scope. */
export function applyEventFilters(b: SqlBuilder, user: SessionUser, f: EventFilters) {
  b.where(scopeSql(user, "e.chapter_id", "e.sub_chapter_id", b.p.bind(b)));
  if (f.chapterId) b.where(`e.chapter_id = ${b.p(f.chapterId)}`);
  if (f.subChapterId) b.where(`e.sub_chapter_id = ${b.p(f.subChapterId)}`);
  if (f.from) b.where(`e.event_date >= ${b.p(f.from)}`);
  if (f.to) b.where(`e.event_date <= ${b.p(f.to)}`);
  if (f.q) {
    const like = b.p(`%${f.q.trim()}%`);
    b.where(
      `(e.event_name ILIKE ${like} OR e.venue ILIKE ${like} OR e.celebrity_guests ILIKE ${like}
        OR EXISTS (SELECT 1 FROM event_sponsors fsp WHERE fsp.event_id = e.id AND fsp.sponsor_name ILIKE ${like}))`,
    );
  }
}

/** Ticket totals per event (alias tc), joined LATERAL so every event gets one row. */
const TICKETS_LATERAL = `LEFT JOIN LATERAL (
    SELECT count(*)::int AS ticket_categories_count,
           COALESCE(sum(tc.price * tc.quantity_sold), 0) AS ticket_revenue,
           COALESCE(sum(tc.quantity_sold), 0)::int AS tickets_sold,
           sum(tc.quantity_available)::int AS tickets_available,
           string_agg(tc.name || ' ' || e.currency || ' ' || to_char(tc.price, 'FM999,999,999,990.00'), ' · ' ORDER BY tc.sort_order, lower(tc.name)) AS ticket_prices
      FROM event_ticket_categories tc WHERE tc.event_id = e.id
  ) t ON TRUE`;

/** Sponsor totals per event (alias sp), joined LATERAL so every event gets one row. */
const SPONSORS_LATERAL = `LEFT JOIN LATERAL (
    SELECT count(*)::int AS sponsors_count, COALESCE(sum(es.amount), 0)::float8 AS total_sponsorship
      FROM event_sponsors es WHERE es.event_id = e.id
  ) sp ON TRUE`;

const COLUMNS = `e.id, e.chapter_id, c.name AS chapter_name, e.sub_chapter_id, s.name AS sub_chapter_name,
  e.event_name, e.event_date, e.venue, e.currency, e.celebrity_guests, e.venue_capacity, e.total_attended,
  e.amount_pledged, e.funds_collected, e.funds_collected_as_of, e.admin_notes,
  u.name AS created_by_name, e.created_at, e.updated_at,
  t.ticket_categories_count, t.ticket_revenue, t.tickets_sold, t.tickets_available, t.ticket_prices,
  sp.sponsors_count, sp.total_sponsorship`;
const FROM = `FROM events e
  JOIN chapters c ON c.id = e.chapter_id
  JOIN sub_chapters s ON s.id = e.sub_chapter_id
  LEFT JOIN users u ON u.id = e.created_by
  ${TICKETS_LATERAL}
  ${SPONSORS_LATERAL}`;

function hideNotes(user: SessionUser, rows: EventRow[]): EventRow[] {
  if (!canViewAdminNotes(user)) for (const r of rows) r.admin_notes = null;
  return rows;
}

export async function listEvents(user: SessionUser, f: EventFilters, limit = 2000): Promise<EventRow[]> {
  const b = new SqlBuilder();
  applyEventFilters(b, user, f);
  const rows = await query<EventRow>(
    `SELECT ${COLUMNS} ${FROM} ${b.whereSql()}
     ORDER BY e.event_date DESC NULLS LAST, e.event_name, e.id LIMIT ${Math.min(Math.max(limit, 1), 20000)}`,
    b.params,
  );
  return hideNotes(user, rows);
}

export async function getEvent(user: SessionUser, id: string): Promise<EventRow | null> {
  const b = new SqlBuilder();
  b.where(`e.id = ${b.p(id)}`);
  applyEventFilters(b, user, {});
  const row = await queryOne<EventRow>(`SELECT ${COLUMNS} ${FROM} ${b.whereSql()}`, b.params);
  return row ? hideNotes(user, [row])[0] : null;
}

/** Ticket categories of the given events (callers must only pass events the user can see). */
export async function ticketCategories(eventIds: string[]): Promise<TicketCategory[]> {
  if (!eventIds.length) return [];
  return query<TicketCategory>(
    `SELECT id, event_id, name, price, quantity_available, quantity_sold, price * quantity_sold AS total, sort_order
       FROM event_ticket_categories WHERE event_id = ANY($1::uuid[])
      ORDER BY event_id, sort_order, lower(name)`,
    [eventIds],
  );
}

/**
 * Replaces an event's ticket categories with the given list (inside a transaction).
 * Rows keep their id when it is sent back, so unchanged categories are updated in place.
 * Returns a short text describing the change (for the audit log), or null when nothing changed.
 */
export async function setTicketCategories(client: PoolClient, eventId: string, cats: TicketCategoryInput[]): Promise<string | null> {
  const before = (
    await client.query<{ id: string; name: string; price: number; quantity_available: number | null; quantity_sold: number }>(
      "SELECT id, name, price, quantity_available, quantity_sold FROM event_ticket_categories WHERE event_id = $1 ORDER BY sort_order",
      [eventId],
    )
  ).rows;
  const keepIds = new Set(cats.map((c) => c.id).filter((x): x is string => !!x && before.some((b) => b.id === x)));
  const removed = before.filter((b) => !keepIds.has(b.id));
  if (removed.length) await client.query("DELETE FROM event_ticket_categories WHERE id = ANY($1::uuid[])", [removed.map((r) => r.id)]);
  // Temporarily rename kept rows so a swap of names between two rows cannot trip the unique index.
  if (keepIds.size) await client.query("UPDATE event_ticket_categories SET name = '~' || id::text WHERE id = ANY($1::uuid[])", [[...keepIds]]);
  const parts: string[] = [];
  for (const [i, c] of cats.entries()) {
    const vals = [c.name, c.price, c.quantity_available, c.quantity_sold, (i + 1) * 10];
    const old = c.id && keepIds.has(c.id) ? before.find((b) => b.id === c.id) : undefined;
    if (old) {
      await client.query(
        "UPDATE event_ticket_categories SET name = $2, price = $3, quantity_available = $4, quantity_sold = $5, sort_order = $6 WHERE id = $1",
        [old.id, ...vals],
      );
      const changed = old.name !== c.name || Number(old.price) !== c.price || old.quantity_available !== c.quantity_available || old.quantity_sold !== c.quantity_sold;
      if (changed) parts.push(`changed ${old.name === c.name ? c.name : `${old.name} → ${c.name}`} (price ${c.price}, sold ${c.quantity_sold}${c.quantity_available !== null ? `/${c.quantity_available}` : ""})`);
    } else {
      await client.query(
        "INSERT INTO event_ticket_categories (event_id, name, price, quantity_available, quantity_sold, sort_order) VALUES ($1,$2,$3,$4,$5,$6)",
        [eventId, ...vals],
      );
      parts.push(`added ${c.name} (price ${c.price}, sold ${c.quantity_sold}${c.quantity_available !== null ? `/${c.quantity_available}` : ""})`);
    }
  }
  if (removed.length) parts.push(`removed ${removed.map((r) => r.name).join(", ")}`);
  return parts.length ? `Ticket categories: ${parts.join("; ")}` : null;
}

/** Sponsors of the given events, by category order of appearance (callers must only pass events the user can see). */
export async function eventSponsors(eventIds: string[]): Promise<EventSponsor[]> {
  if (!eventIds.length) return [];
  return query<EventSponsor>(
    `SELECT id, event_id, category, sponsor_name, amount::float8 AS amount, notes, sort_order
       FROM event_sponsors WHERE event_id = ANY($1::uuid[])
      ORDER BY event_id, sort_order, lower(sponsor_name)`,
    [eventIds],
  );
}

/** Sponsors grouped by category (first-seen order), with a subtotal per category. */
export function groupSponsors(rows: EventSponsor[]): { category: string; sponsors: EventSponsor[]; subtotal: number }[] {
  const groups = new Map<string, { category: string; sponsors: EventSponsor[]; subtotal: number }>();
  for (const r of rows) {
    const key = r.category.trim().toLowerCase();
    const g = groups.get(key) ?? { category: r.category, sponsors: [], subtotal: 0 };
    g.sponsors.push(r);
    g.subtotal = Math.round((g.subtotal + (r.amount ?? 0)) * 100) / 100;
    groups.set(key, g);
  }
  return [...groups.values()];
}

const sponsorText = (r: { category: string; sponsor_name: string; amount: number | null }) =>
  `${r.sponsor_name} (${r.category}${r.amount !== null ? `, ${r.amount}` : ""})`;

/**
 * Replaces an event's sponsors with the given list (inside a transaction). Rows keep their id when it is sent back.
 * Returns a short text describing the change (for the audit log), or null when nothing changed.
 */
export async function setEventSponsors(client: PoolClient, eventId: string, rows: EventSponsorInput[]): Promise<string | null> {
  const before = (
    await client.query<{ id: string; category: string; sponsor_name: string; amount: number | null; notes: string | null }>(
      "SELECT id, category, sponsor_name, amount::float8 AS amount, notes FROM event_sponsors WHERE event_id = $1 ORDER BY sort_order",
      [eventId],
    )
  ).rows;
  const keepIds = new Set(rows.map((r) => r.id).filter((x): x is string => !!x && before.some((b) => b.id === x)));
  const removed = before.filter((b) => !keepIds.has(b.id));
  if (removed.length) await client.query("DELETE FROM event_sponsors WHERE id = ANY($1::uuid[])", [removed.map((r) => r.id)]);
  // Temporarily rename kept rows so swapping names between two rows cannot trip the unique index.
  if (keepIds.size) await client.query("UPDATE event_sponsors SET sponsor_name = '~' || id::text WHERE id = ANY($1::uuid[])", [[...keepIds]]);
  const parts: string[] = [];
  for (const [i, r] of rows.entries()) {
    const vals = [r.category, r.sponsor_name, r.amount, r.notes, (i + 1) * 10];
    const old = r.id && keepIds.has(r.id) ? before.find((b) => b.id === r.id) : undefined;
    if (old) {
      await client.query("UPDATE event_sponsors SET category = $2, sponsor_name = $3, amount = $4, notes = $5, sort_order = $6 WHERE id = $1", [old.id, ...vals]);
      if (old.category !== r.category || old.sponsor_name !== r.sponsor_name || old.amount !== r.amount || old.notes !== r.notes) {
        parts.push(`changed ${old.sponsor_name === r.sponsor_name ? r.sponsor_name : `${old.sponsor_name} → ${r.sponsor_name}`} (${r.category}${r.amount !== null ? `, ${r.amount}` : ""})`);
      }
    } else {
      await client.query(
        "INSERT INTO event_sponsors (event_id, category, sponsor_name, amount, notes, sort_order) VALUES ($1,$2,$3,$4,$5,$6)",
        [eventId, ...vals],
      );
      parts.push(`added ${sponsorText(r)}`);
    }
  }
  if (removed.length) parts.push(`removed ${removed.map((r) => r.sponsor_name).join(", ")}`);
  return parts.length ? `Sponsors: ${parts.join("; ")}` : null;
}

export interface EventTotals {
  events: number;
  attended: number;
  ticketsSold: number;
  /** money is never added up across currencies */
  byCurrency: { currency: string; pledged: number; collected: number; tickets: number; sponsorship: number }[];
}

export async function eventTotals(user: SessionUser, f: EventFilters): Promise<EventTotals> {
  const b = new SqlBuilder();
  applyEventFilters(b, user, f);
  const head = await queryOne<{ events: number; attended: number; sold: number }>(
    `SELECT count(*) AS events, COALESCE(sum(e.total_attended), 0) AS attended, COALESCE(sum(t.tickets_sold), 0) AS sold
       FROM events e ${TICKETS_LATERAL} ${b.whereSql()}`,
    b.params,
  );
  const byCurrency = await query<EventTotals["byCurrency"][number]>(
    `SELECT e.currency, COALESCE(sum(e.amount_pledged), 0) AS pledged, COALESCE(sum(e.funds_collected), 0) AS collected,
            COALESCE(sum(t.ticket_revenue), 0) AS tickets, COALESCE(sum(sp.total_sponsorship), 0) AS sponsorship
       FROM events e ${TICKETS_LATERAL} ${SPONSORS_LATERAL} ${b.whereSql()}
      GROUP BY e.currency ORDER BY count(*) DESC, e.currency`,
    b.params,
  );
  return { events: head?.events ?? 0, attended: head?.attended ?? 0, ticketsSold: head?.sold ?? 0, byCurrency };
}

/** Chapters (with their affiliation) the user may add / move events to. */
export async function eventChapterOptions(user: SessionUser): Promise<{ id: string; name: string; parent: string }[]> {
  const { getUnitOptions } = await import("./units");
  const opts = await getUnitOptions(user, "write");
  const parents = new Map(opts.chapters.map((c) => [c.id, c.name]));
  return opts.subChapters
    .map((s) => ({ id: s.id, name: s.name, parent: parents.get(s.chapter_id) ?? "" }))
    .sort((a, b) => a.parent.localeCompare(b.parent) || a.name.localeCompare(b.name));
}
