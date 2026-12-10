import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { volunteerFullName, volunteerPatchSchema } from "@/lib/validation";
import { resolveSupportAreas, supportAreaIdsOfVolunteer, syncVolunteerSupportAreas } from "@/lib/data/support-areas";
import { canManageUnit, canRateVolunteer, canViewDob } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { lockAndCheckDependents } from "@/lib/delete";
import { audit, diff } from "@/lib/audit";
import { findDuplicates, updateVolunteerRow } from "@/lib/data/volunteers";
import { resolveUnit } from "@/lib/data/units";
import { syncVolunteerEvents } from "@/lib/data/event-volunteers";
import { syncVolunteerCategories } from "@/lib/data/volunteer-categories";
import { addRating } from "@/lib/data/ratings";

export const PATCH = routeWithId(async ({ req, user, id }) => {
  // events are saved separately (event_volunteers), so they are kept out of the volunteer row and its diff
  const { events, category_ids, support_area_ids, rating, ...d } = await parseJson(req, volunteerPatchSchema);
  const before = await queryOne<Record<string, unknown> & { support_area_other: string | null; chapter_id: string; sub_chapter_id: string | null; full_name: string; first_name: string | null; last_name: string | null; email: string | null; phone: string | null; date_of_birth: string | null }>(
    `SELECT full_name, first_name, last_name, email, phone_code, phone, country, province, chapter_id, sub_chapter_id, city,
            support_area_other, hours_per_week, volunteer_format, designation, profession, date_of_birth,
            start_date, status, onboarding_status, skills, current_responsibilities, notes
       FROM volunteers WHERE id = $1`,
    [id],
  );
  if (!before) throw notFound("Volunteer");
  if (!canManageUnit(user, before.chapter_id, before.sub_chapter_id)) throw forbidden();
  // support areas (only when sent): a deactivated option is accepted only when the volunteer already has it;
  // "Other" needs a description (the one already saved counts when no new one is sent)
  if (support_area_ids) {
    const areaInput = { support_area_ids, support_area_other: d.support_area_other !== undefined ? d.support_area_other : before.support_area_other };
    await resolveSupportAreas(areaInput, await supportAreaIdsOfVolunteer(id));
    d.support_area_other = areaInput.support_area_other;
  }
  // optional rating (Rating card): only for users who may rate this volunteer (checked again by addRating)
  if (rating && !canRateVolunteer(user, before.chapter_id, before.sub_chapter_id)) throw forbidden("You cannot rate this volunteer.");
  if (!canViewDob(user)) delete d.date_of_birth;
  if (d.first_name !== undefined || d.last_name !== undefined) {
    d.full_name = volunteerFullName({
      first_name: d.first_name !== undefined ? d.first_name : before.first_name,
      last_name: d.last_name !== undefined ? d.last_name : before.last_name,
      full_name: before.full_name,
    });
  } else if (d.full_name === null) {
    delete d.full_name;
  }
  if (d.date_of_birth && d.date_of_birth > new Date().toISOString().slice(0, 10)) {
    throw new ApiError(422, "Date of birth cannot be in the future.", { date_of_birth: "Cannot be in the future" });
  }

  const chapterId = d.chapter_id ?? before.chapter_id;
  const subId = d.sub_chapter_id !== undefined ? d.sub_chapter_id : d.chapter_id && d.chapter_id !== before.chapter_id ? null : before.sub_chapter_id;
  if (chapterId !== before.chapter_id || subId !== before.sub_chapter_id) {
    if (!(await resolveUnit(chapterId, subId))) throw new ApiError(422, "The chapter does not belong to the selected affiliation.", { sub_chapter_id: "Not part of this affiliation" });
    if (!canManageUnit(user, chapterId, subId)) throw forbidden("You cannot move a volunteer to a unit you do not manage.");
    const leads = await queryOne<{ n: number }>("SELECT count(*) AS n FROM leadership_assignments WHERE volunteer_id = $1 AND status = 'active'", [id]);
    if (leads && leads.n > 0) throw new ApiError(409, "End this volunteer's active management roles before moving them to another unit.");
    d.chapter_id = chapterId;
    d.sub_chapter_id = subId;
  }
  if (d.status === "inactive" && before.status !== "inactive") {
    const leads = await queryOne<{ n: number }>("SELECT count(*) AS n FROM leadership_assignments WHERE volunteer_id = $1 AND status = 'active'", [id]);
    if (leads && leads.n > 0) throw new ApiError(409, "End this volunteer's active management roles before deactivating them.");
  }

  const merged = {
    full_name: d.full_name ?? before.full_name,
    email: d.email !== undefined ? d.email : before.email,
    phone: d.phone !== undefined ? d.phone : before.phone,
    date_of_birth: d.date_of_birth !== undefined ? d.date_of_birth : before.date_of_birth,
  };
  const dups = (await findDuplicates(merged, id)).filter((x) => x.reason === "Same email");
  if (dups.length) throw new ApiError(409, `Another volunteer already uses this email (${dups[0].volunteer_code}).`, { email: "Already in use" });

  await transaction(async (client) => {
    await updateVolunteerRow(client, user, id, d);
    // Volunteer Categories (only when sent): a deactivated category stays only if the volunteer already had it
    const cats = category_ids ? await syncVolunteerCategories(client, id, category_ids) : null;
    const areas = support_area_ids ? await syncVolunteerSupportAreas(client, id, support_area_ids) : null;
    // "Events volunteered at" (only when sent): tags on events outside the user's scope are kept as they are
    if (events) {
      await syncVolunteerEvents(client, user, {
        volunteer: { id, full_name: merged.full_name, chapter_id: chapterId, sub_chapter_id: subId },
        desired: events,
      });
    }
    if (d.status === "inactive" && before.status !== "inactive") {
      await client.query("DELETE FROM task_assignees ta USING tasks t WHERE ta.task_id = t.id AND ta.volunteer_id = $1 AND t.status IN ('todo','in_progress','blocked')", [id]);
    }
    const fields = d;
    const action = d.status === "inactive" && before.status !== "inactive" ? "deactivate" : d.status && before.status === "inactive" && d.status !== "inactive" ? "reactivate" : "update";
    await audit(
      user,
      {
        action,
        entityType: "volunteer",
        entityId: id,
        chapterId: chapterId,
        subChapterId: subId,
        summary: `${action === "update" ? "Updated" : action === "deactivate" ? "Deactivated" : "Reactivated"} volunteer ${merged.full_name}`,
        changes: { ...diff(before, fields as Record<string, unknown>), ...(cats ? { categories: cats } : {}), ...(areas ? { support_areas: areas } : {}) },
      },
      client,
    );
    // optional rating (after the events, so it can be for one of them); audited by addRating
    if (rating) await addRating(client, user, id, rating);
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  const v = await queryOne<{ chapter_id: string; sub_chapter_id: string | null }>("SELECT chapter_id, sub_chapter_id FROM volunteers WHERE id = $1", [id]);
  if (!v) throw notFound("Volunteer");
  if (!canManageUnit(user, v.chapter_id, v.sub_chapter_id)) throw forbidden();
  await transaction(async (client) => {
    await lockAndCheckDependents(client, "volunteers", id, "volunteer", [
      ["SELECT 1 FROM leadership_assignments WHERE volunteer_id = $1", ["management record", "management records"]],
      ["SELECT 1 FROM task_assignees WHERE volunteer_id = $1", ["task assignment", "task assignments"]],
      ["SELECT 1 FROM program_assignments WHERE volunteer_id = $1", ["program they are assigned to", "programs they are assigned to"]],
      ["SELECT 1 FROM event_volunteers WHERE volunteer_id = $1", ["event they volunteered at", "events they volunteered at"]],
      ["SELECT 1 FROM unit_members WHERE volunteer_id = $1", ["affiliation or chapter membership", "affiliation or chapter memberships"]],
    ], "Deactivate the volunteer instead to keep their history.");
    // Program participation rows are removed with the volunteer (ON DELETE CASCADE).
    const { rows } = await client.query<{ full_name: string; volunteer_code: string }>("DELETE FROM volunteers WHERE id = $1 RETURNING full_name, volunteer_code", [id]);
    await audit(user, { action: "delete", entityType: "volunteer", entityId: id, chapterId: v.chapter_id, subChapterId: v.sub_chapter_id, summary: `Deleted volunteer ${rows[0].full_name} (${rows[0].volunteer_code})` }, client);
  });
  return { ok: true };
});
