import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getVolunteer } from "@/lib/data/volunteers";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { canManageUnit, canViewDob } from "@/lib/permissions";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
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
  const programs = await programOptions();
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: v.full_name, href: `/volunteers/${id}` }, { label: "Edit" }]} title={`Edit ${v.full_name}`} description={v.volunteer_code} />
      <VolunteerForm initial={{ ...v, id }} units={units} programs={programs} showDob={canViewDob(user)} requireSub={user.role === "sub_chapter_lead"} />
    </>
  );
}
