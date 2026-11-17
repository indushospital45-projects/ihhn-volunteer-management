import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { canViewDob, canWrite } from "@/lib/permissions";
import { uuidParam } from "@/lib/page-helpers";
import { EmptyState, PageHeader } from "@/components/ui";
import { VolunteerForm } from "@/components/forms/volunteer-form";

export const metadata = { title: "Add volunteer" };

export default async function NewVolunteerPage({ searchParams }: { searchParams: Promise<{ chapter?: string; sub?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canWrite(user)) redirect("/volunteers");
  const units = await getUnitOptions(user, "write");
  const programs = await programOptions();
  const chapter = uuidParam(sp.chapter);
  const sub = uuidParam(sp.sub);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: "Add" }]} title="Add volunteer" />
      {units.chapters.length === 0 ? (
        <EmptyState title="No chapter available" description="You are not assigned to any active chapter or sub-chapter. Ask an administrator to update your access." />
      ) : (
        <VolunteerForm
          units={units}
          programs={programs}
          showDob={canViewDob(user)}
          requireSub={user.role === "sub_chapter_lead"}
          initial={
            chapter
              ? {
                  full_name: "", email: null, phone_code: null, phone: null, chapter_id: chapter, sub_chapter_id: sub, city: null, designation: null,
                  profession: null, date_of_birth: null, start_date: null, status: "active", onboarding_status: "not_started", skills: null,
                  current_responsibilities: null, notes: null, program_ids: [],
                }
              : undefined
          }
        />
      )}
    </>
  );
}
