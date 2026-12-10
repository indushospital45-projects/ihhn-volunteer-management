import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { volunteerCreateSchema, volunteerFullName } from "@/lib/validation";
import { resolveSupportAreas, syncVolunteerSupportAreas } from "@/lib/data/support-areas";
import { canManageUnit, canRateVolunteer } from "@/lib/permissions";
import { transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { findDuplicates, insertVolunteer } from "@/lib/data/volunteers";
import { resolveUnit } from "@/lib/data/units";
import { syncVolunteerEvents } from "@/lib/data/event-volunteers";
import { syncVolunteerCategories } from "@/lib/data/volunteer-categories";
import { addRating } from "@/lib/data/ratings";

export const POST = route(async ({ req, user }) => {
  const { events, category_ids, support_area_ids, rating, ...d } = await parseJson(req, volunteerCreateSchema);
  // "Which area would you like to support?" (at least one, checked by the schema): every option must be active;
  // "Other" needs a description
  const areaInput = { support_area_ids, support_area_other: d.support_area_other };
  await resolveSupportAreas(areaInput, []);
  d.support_area_other = areaInput.support_area_other;
  const fullName = volunteerFullName(d);
  d.full_name = fullName;
  if (d.date_of_birth && d.date_of_birth > new Date().toISOString().slice(0, 10)) {
    throw new ApiError(422, "Date of birth cannot be in the future.", { date_of_birth: "Cannot be in the future" });
  }
  const unit = await resolveUnit(d.chapter_id, d.sub_chapter_id);
  if (!unit) throw new ApiError(422, "The chapter does not belong to the selected affiliation.", { sub_chapter_id: "Not part of this affiliation" });
  if (!canManageUnit(user, d.chapter_id, d.sub_chapter_id)) throw forbidden("You can only add volunteers to your own affiliation or chapter.");
  // optional rating: only for users who may rate volunteers in this unit (checked again by addRating)
  if (rating && !canRateVolunteer(user, d.chapter_id, d.sub_chapter_id)) throw forbidden("You cannot rate volunteers in this affiliation or chapter.");

  const dups = await findDuplicates({ ...d, full_name: fullName });
  const hardDup = dups.find((x) => x.reason === "Same email");
  if (hardDup) throw new ApiError(409, `A volunteer with this email already exists (${hardDup.volunteer_code} – ${hardDup.full_name}).`, { email: "Already in use" });
  if (dups.length && !d.confirm_not_duplicate) {
    return Response.json({ error: "Possible duplicate found.", duplicates: dups.map(({ email: _e, ...r }) => r) }, { status: 409 });
  }

  const created = await transaction(async (client) => {
    const row = await insertVolunteer(client, user, d);
    // Volunteer Categories (at least one, checked by the schema): each must exist and be active
    const cats = await syncVolunteerCategories(client, row.id, category_ids);
    const areas = await syncVolunteerSupportAreas(client, row.id, support_area_ids);
    await audit(
      user,
      {
        action: "create",
        entityType: "volunteer",
        entityId: row.id,
        chapterId: d.chapter_id,
        subChapterId: d.sub_chapter_id,
        summary: `Added volunteer ${fullName} (${row.volunteer_code})`,
        changes:
          cats || areas
            ? { ...(cats ? { categories: { from: [], to: cats.to } } : {}), ...(areas ? { support_areas: { from: [], to: areas.to } } : {}) }
            : undefined,
      },
      client,
    );
    // "Events volunteered at": every event must exist and be in the user's scope (checked inside)
    if (events?.length) {
      await syncVolunteerEvents(client, user, {
        volunteer: { id: row.id, full_name: fullName, chapter_id: d.chapter_id, sub_chapter_id: d.sub_chapter_id },
        desired: events,
      });
    }
    // optional rating from the form's Rating card: saved after the events, so it can be for one of them.
    // addRating checks the permission, refuses one's own volunteer record and writes its own audit entry.
    if (rating) await addRating(client, user, row.id, rating);
    return row;
  });
  return created;
});
