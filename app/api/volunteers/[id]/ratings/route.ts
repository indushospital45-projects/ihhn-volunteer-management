import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { volunteerRatingSchema } from "@/lib/validation";
import { canViewRatings, scopeSql } from "@/lib/permissions";
import { queryOne, SqlBuilder, transaction } from "@/lib/db";
import { addRating, ratingHistory } from "@/lib/data/ratings";

/** A volunteer's rating history (newest first). Viewers: not allowed (ratings are internal). */
export const GET = routeWithId(async ({ user, id }) => {
  if (!canViewRatings(user)) throw forbidden();
  const b = new SqlBuilder();
  b.where(`v.id = ${b.p(id)}`);
  b.where(scopeSql(user, "v.chapter_id", "v.sub_chapter_id", b.p.bind(b)));
  const v = await queryOne<{ current_rating: number | null; average_rating: number | null; rating_count: number }>(
    `SELECT v.current_rating::int AS current_rating, v.average_rating::float8 AS average_rating, v.rating_count FROM volunteers v ${b.whereSql()}`,
    b.params,
  );
  if (!v) throw notFound("Volunteer");
  return { ...v, ratings: await ratingHistory(user, id) };
});

/**
 * Rates a volunteer: { rating: 1–5, comment?, event_id? }. Permission (role, unit, not one's own record) and the
 * event are checked by addRating(); every rating is written to the audit log.
 */
export const POST = routeWithId(async ({ req, user, id }) => {
  if (!canViewRatings(user)) throw forbidden();
  const d = await parseJson(req, volunteerRatingSchema);
  const saved = await transaction((client) => addRating(client, user, id, d));
  return { ok: true, ...saved };
});
