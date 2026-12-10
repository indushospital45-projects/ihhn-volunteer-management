import "server-only";
import type { PoolClient } from "pg";
import { query, SqlBuilder } from "../db";
import { ApiError, forbidden, notFound } from "../api";
import { audit } from "../audit";
import { canRateVolunteer, canViewRatings, isOwnVolunteerRecord, scopeSql, type SessionUser } from "../permissions";
import type { VolunteerRatingInput } from "../validation";
import { eventLabel } from "./event-volunteers";
import { applyVolunteerFilters, type VolunteerFilters } from "./volunteers";

// Volunteer star ratings (table volunteer_ratings). The displayed rating is the most recent one; volunteers also
// carry the average and the number of ratings (cached columns kept in step by a database trigger, migration 018).
// Ratings are internal: every function here returns nothing for Viewer / read-only users.

export { ratingColumns, ratingFilterSql, type RatingSummary } from "./rating-sql";

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

export interface RatingHistoryRow {
  id: string;
  rating: number;
  comment: string | null;
  event_id: string | null;
  /** "Annual Gala – 12 Mar 2026 – Houston"; null when no event or the event is outside the user's scope */
  event_label: string | null;
  rated_by_name: string | null;
  created_at: string;
}

/** A volunteer's ratings, newest first. Empty for Viewers. The caller checks that the volunteer is in scope. */
export async function ratingHistory(user: SessionUser, volunteerId: string): Promise<RatingHistoryRow[]> {
  if (!canViewRatings(user)) return [];
  const b = new SqlBuilder();
  const eventVisible = scopeSql(user, "e.chapter_id", "e.sub_chapter_id", b.p.bind(b));
  const rows = await query<Omit<RatingHistoryRow, "event_label"> & { event_name: string | null; event_date: string | null; sub_chapter_name: string | null; event_visible: boolean | null }>(
    `SELECT r.id, r.rating::int AS rating, r.comment, r.event_id, e.event_name, e.event_date, s.name AS sub_chapter_name,
            ${eventVisible} AS event_visible, u.name AS rated_by_name, r.created_at
       FROM volunteer_ratings r
       LEFT JOIN events e ON e.id = r.event_id
       LEFT JOIN sub_chapters s ON s.id = e.sub_chapter_id
       LEFT JOIN users u ON u.id = r.rated_by
      WHERE r.volunteer_id = ${b.p(volunteerId)}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT 500`,
    b.params,
  );
  return rows.map(({ event_name, event_date, sub_chapter_name, event_visible, ...r }) => ({
    ...r,
    event_id: event_visible ? r.event_id : null,
    event_label: event_name && event_visible ? eventLabel(event_name, event_date, sub_chapter_name ?? "") : r.event_id ? "An event outside your affiliation or chapter" : null,
  }));
}

/** Latest rating given for this event, per volunteer (event page → Volunteers tab). Empty for Viewers. */
export async function eventRatings(user: SessionUser, eventId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!canViewRatings(user)) return out;
  const rows = await query<{ volunteer_id: string; rating: number }>(
    `SELECT DISTINCT ON (r.volunteer_id) r.volunteer_id, r.rating::int AS rating
       FROM volunteer_ratings r WHERE r.event_id = $1
      ORDER BY r.volunteer_id, r.created_at DESC, r.id DESC`,
    [eventId],
  );
  for (const r of rows) out.set(r.volunteer_id, r.rating);
  return out;
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/**
 * Adds a rating. Checks on the server: the user may rate volunteers in the volunteer's unit, it is not their own
 * volunteer record, and the event (if any) is one the volunteer is tagged on and the user can see.
 * The cached columns on volunteers are refreshed by the database trigger. Logged in the audit log.
 */
export async function addRating(client: PoolClient, user: SessionUser, volunteerId: string, d: VolunteerRatingInput): Promise<{ id: string; current_rating: number; average_rating: number; rating_count: number }> {
  const { rows } = await client.query<{ id: string; full_name: string; email: string | null; chapter_id: string; sub_chapter_id: string | null }>(
    "SELECT id, full_name, email, chapter_id, sub_chapter_id FROM volunteers WHERE id = $1 FOR UPDATE",
    [volunteerId],
  );
  const v = rows[0];
  if (!v) throw notFound("Volunteer");
  if (!canRateVolunteer(user, v.chapter_id, v.sub_chapter_id)) throw forbidden("You can only rate volunteers in your own affiliation or chapter.");
  if (isOwnVolunteerRecord(user, v.email)) throw forbidden("You cannot rate your own volunteer record.");

  let eventName: string | null = null;
  if (d.event_id) {
    const b = new SqlBuilder();
    b.where(`ev.volunteer_id = ${b.p(volunteerId)}`);
    b.where(`ev.event_id = ${b.p(d.event_id)}`);
    b.where(scopeSql(user, "e.chapter_id", "e.sub_chapter_id", b.p.bind(b)));
    const ev = await client.query<{ event_name: string }>(`SELECT e.event_name FROM event_volunteers ev JOIN events e ON e.id = ev.event_id ${b.whereSql()}`, b.params);
    if (!ev.rows[0]) throw new ApiError(422, "Choose an event this volunteer is tagged on.", { event_id: "Not one of this volunteer's events" });
    eventName = ev.rows[0].event_name;
  }

  const ins = await client.query<{ id: string }>(
    "INSERT INTO volunteer_ratings (volunteer_id, rating, comment, event_id, rated_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [volunteerId, d.rating, d.comment, d.event_id, user.id],
  );
  const id = ins.rows[0].id;
  const cached = await client.query<{ current_rating: number; average_rating: number; rating_count: number }>(
    "SELECT current_rating::int AS current_rating, average_rating::float8 AS average_rating, rating_count FROM volunteers WHERE id = $1",
    [volunteerId],
  );
  await audit(
    user,
    {
      action: "rate",
      entityType: "volunteer_rating",
      entityId: id,
      chapterId: v.chapter_id,
      subChapterId: v.sub_chapter_id,
      summary: `Rated volunteer ${v.full_name} ${d.rating}/5${eventName ? ` for ${eventName}` : ""}`,
      changes: { volunteer_id: volunteerId, rating: d.rating, event_id: d.event_id, comment: d.comment },
    },
    client,
  );
  return { id, ...cached.rows[0] };
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

/** Volunteers by displayed star rating (5 → 1, then "Not rated yet"), within the volunteer filters. */
export async function ratingBreakdown(user: SessionUser, f: VolunteerFilters): Promise<{ key: string; label: string; value: number }[]> {
  if (!canViewRatings(user)) return [];
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  const rows = await query<{ rating: number | null; n: number }>(
    `SELECT v.current_rating::int AS rating, count(*)::int AS n FROM volunteers v JOIN chapters c ON c.id = v.chapter_id
       ${b.whereSql()} GROUP BY v.current_rating`,
    b.params,
  );
  const count = (r: number | null) => rows.find((x) => x.rating === r)?.n ?? 0;
  return [
    ...[5, 4, 3, 2, 1].map((n) => ({ key: String(n), label: `${"★".repeat(n)}${"☆".repeat(5 - n)} ${n} star${n === 1 ? "" : "s"}`, value: count(n) })),
    { key: "none", label: "Not rated yet", value: count(null) },
  ];
}

export interface TopRatedRow {
  id: string;
  full_name: string;
  volunteer_code: string;
  chapter_name: string;
  sub_chapter_name: string | null;
  current_rating: number;
  average_rating: number;
  rating_count: number;
}

/** Highest rated volunteers within the filters: by displayed rating, then average, then number of ratings. */
export async function topRatedVolunteers(user: SessionUser, f: VolunteerFilters, limit = 10): Promise<TopRatedRow[]> {
  if (!canViewRatings(user)) return [];
  const b = new SqlBuilder();
  applyVolunteerFilters(b, user, f);
  b.where("v.current_rating IS NOT NULL");
  return query<TopRatedRow>(
    `SELECT v.id, v.full_name, v.volunteer_code, c.name AS chapter_name, s.name AS sub_chapter_name,
            v.current_rating::int AS current_rating, v.average_rating::float8 AS average_rating, v.rating_count
       FROM volunteers v JOIN chapters c ON c.id = v.chapter_id LEFT JOIN sub_chapters s ON s.id = v.sub_chapter_id
       ${b.whereSql()}
      ORDER BY v.current_rating DESC, v.average_rating DESC, v.rating_count DESC, v.full_name
      LIMIT ${Math.min(Math.max(limit, 1), 50)}`,
    b.params,
  );
}
