import "server-only";
import { canViewRatings, type SessionUser } from "../permissions";

/**
 * SQL columns with a volunteer's cached rating (alias v by default). NULL for users who may not see ratings, so
 * the values never reach a Viewer's page or export.
 */
export function ratingColumns(user: SessionUser, alias = "v"): string {
  if (!canViewRatings(user)) return "NULL::int AS current_rating, NULL::float8 AS average_rating, NULL::int AS rating_count";
  return `${alias}.current_rating::int AS current_rating, ${alias}.average_rating::float8 AS average_rating, ${alias}.rating_count AS rating_count`;
}

/** The cached rating values of a volunteer row (null for users who may not see ratings). */
export interface RatingSummary {
  current_rating: number | null;
  average_rating: number | null;
  rating_count: number | null;
}

/** SQL condition for the Volunteers "Rating" filter (alias v), on the displayed (most recent) rating. */
export function ratingFilterSql(filter: string): string | null {
  switch (filter) {
    case "5":
      return "v.current_rating = 5";
    case "4plus":
      return "v.current_rating >= 4";
    case "3plus":
      return "v.current_rating >= 3";
    case "2minus":
      return "v.current_rating <= 2";
    case "none":
      return "v.current_rating IS NULL";
    default:
      return null;
  }
}
