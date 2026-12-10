import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getVolunteer } from "@/lib/data/volunteers";
import { getUnitOptions } from "@/lib/data/units";
import { supportAreaOptions } from "@/lib/data/support-areas";
import { volunteerCategoryOptions } from "@/lib/data/volunteer-categories";
import { eventOptions, eventsForVolunteer } from "@/lib/data/event-volunteers";
import { canManageUnit, canRateVolunteer, canViewDob, isOwnVolunteerRecord } from "@/lib/permissions";
import { assertUuid } from "@/lib/page-helpers";
import { VolunteerForm } from "@/components/forms/volunteer-form";

export const metadata = { title: "Edit volunteer" };

export default async function EditVolunteerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  const v = await getVolunteer(user, id);
  if (!v) notFound();
  if (!canManageUnit(user, v.chapter_id, v.sub_chapter_id)) redirect(`/volunteers/${id}`);
  const units = await getUnitOptions(user, "write");
  // make sure the current unit is selectable even if it was deactivated
  if (!units.chapters.some((c) => c.id === v.chapter_id)) units.chapters.push({ id: v.chapter_id, name: v.chapter_name });
  if (v.sub_chapter_id && !units.subChapters.some((s) => s.id === v.sub_chapter_id)) units.subChapters.push({ id: v.sub_chapter_id, name: v.sub_chapter_name ?? "", chapter_id: v.chapter_id });
  // the volunteer keeps deactivated options until they are unticked
  const supportAreaIds = v.support_areas.map((a) => a.id);
  const supportAreas = await supportAreaOptions(supportAreaIds);
  // events in the user's scope, and the volunteer's current tags (tags outside the scope are only counted)
  const events = await eventOptions(user);
  const tagged = await eventsForVolunteer(user, id);
  // active categories, plus the volunteer's deactivated ones (kept until changed)
  const categoryIds = v.categories.map((c) => c.id);
  const categories = await volunteerCategoryOptions(categoryIds);
  return (
    <>
      <VolunteerForm
        breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: v.full_name, href: `/volunteers/${id}` }, { label: "Edit" }]}
        initial={{ ...v, id, category_ids: categoryIds, support_area_ids: supportAreaIds }}
        units={units}
        supportAreas={supportAreas}
        categoryOptions={categories}
        showDob={canViewDob(user)}
        requireSub={user.role === "sub_chapter_lead"}
        eventOptions={events.map((e) => ({ id: e.id, label: e.label, detail: e.chapter_name, search: e.event_date ?? "" }))}
        initialEvents={tagged.events.map((e) => ({ event_id: e.event_id, role_at_event: e.role_at_event, label: e.label }))}
        hiddenEvents={tagged.hidden}
        rating={
          canRateVolunteer(user, v.chapter_id, v.sub_chapter_id) && !isOwnVolunteerRecord(user, v.email)
            ? { current: v.current_rating, average: v.average_rating, count: v.rating_count ?? 0 }
            : undefined
        }
      />
    </>
  );
}
