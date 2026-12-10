import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getUnitOptions } from "@/lib/data/units";
import { supportAreaOptions } from "@/lib/data/support-areas";
import { volunteerCategoryOptions } from "@/lib/data/volunteer-categories";
import { eventOptions } from "@/lib/data/event-volunteers";
import { canViewDob, canViewRatings, canWrite } from "@/lib/permissions";
import { uuidParam } from "@/lib/page-helpers";
import { EmptyState, PageHeader } from "@/components/ui";
import { VolunteerForm } from "@/components/forms/volunteer-form";

export const metadata = { title: "Add volunteer" };

export default async function NewVolunteerPage({ searchParams }: { searchParams: Promise<{ chapter?: string; sub?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canWrite(user)) redirect("/volunteers");
  const units = await getUnitOptions(user, "write");
  const supportAreas = await supportAreaOptions();
  const events = await eventOptions(user);
  const categories = await volunteerCategoryOptions();
  const chapter = uuidParam(sp.chapter);
  const sub = uuidParam(sp.sub);
  return (
    <>
      {units.chapters.length === 0 ? (
        <>
        <PageHeader breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: "Add" }]} title="Volunteer Profile" />
        <EmptyState title="No affiliation available" description="You are not assigned to any active affiliation or chapter. Ask an administrator to update your access." />
        </>
      ) : (
        <VolunteerForm
          breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: "Add" }]}
          units={units}
          supportAreas={supportAreas}
          categoryOptions={categories}
          eventOptions={events.map((e) => ({ id: e.id, label: e.label, detail: e.chapter_name, search: e.event_date ?? "" }))}
          showDob={canViewDob(user)}
          requireSub={user.role === "sub_chapter_lead"}
          // Rating card: users who may rate (admins, Affiliation Leads, Chapter Leads); every unit they can add a
          // volunteer to is in their scope. The server checks the chosen unit again.
          rating={canViewRatings(user) ? { current: null, average: null, count: 0 } : undefined}
          initial={
            chapter
              ? {
                  full_name: "", email: null, phone_code: null, phone: null, chapter_id: chapter, sub_chapter_id: sub, city: null, designation: null,
                  profession: null, date_of_birth: null, start_date: null, status: "active", onboarding_status: "not_started", skills: null,
                  current_responsibilities: null, notes: null,
                }
              : undefined
          }
        />
      )}
    </>
  );
}
