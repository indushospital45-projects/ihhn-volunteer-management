import "server-only";
import { ApiError } from "./api";
import { overCapacity } from "./constants";

/** Columns written from the event form (chapter_id is derived from the chapter). */
export const EVENT_FIELDS = [
  "sub_chapter_id",
  "event_name",
  "event_date",
  "venue",
  "currency",
  "celebrity_guests",
  "venue_capacity",
  "total_attended",
  "amount_pledged",
  "funds_collected",
  "funds_collected_as_of",
  "admin_notes",
] as const;

/**
 * Total attended may exceed the venue capacity only when the user confirms the override and
 * gives the reason in the admin notes.
 */
export function checkEventCapacity(attended: number | null | undefined, capacity: number | null | undefined, confirmed: boolean | undefined, notes: string | null | undefined) {
  if (!overCapacity(attended, capacity)) return;
  if (!confirmed) {
    throw new ApiError(
      422,
      `Total attended (${attended}) is higher than the venue capacity (${capacity}). Tick “Allow attendance above capacity” and give the reason in Admin Notes to save anyway.`,
      { total_attended: "Higher than the venue capacity" },
    );
  }
  if (!notes || !notes.trim()) {
    throw new ApiError(422, "Give the reason for the attendance above capacity in Admin Notes.", { admin_notes: "Reason required for attendance above capacity" });
  }
}
