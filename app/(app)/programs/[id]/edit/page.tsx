import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram } from "@/lib/data/programs";
import { assignmentOptions, teamEditorProps } from "@/lib/data/program-assignments";
import { listWorkAreas, programWorkAreas } from "@/lib/data/work-areas";
import { listActivities } from "@/lib/data/program-plans";
import { monthLabel } from "@/lib/constants";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { ProgramForm } from "@/components/forms/program-forms";

export const metadata = { title: "Edit program" };

export default async function EditProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  if (!canManageReference(user)) redirect(`/programs/${id}`);
  const team = await teamEditorProps(user, id);
  // for the warning when the duration is shortened below months that already have activities
  const planActivities = (await listActivities(user, { programId: id })).map((a) => ({ title: a.title, month_no: a.month_no, month_label: monthLabel(a.month_start) }));
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name, href: `/programs/${id}` }, { label: "Edit" }]} title={`Edit ${p.name}`} />
      <ProgramForm
        initial={{ ...p, id, work_area_ids: (await programWorkAreas(id)).map((w) => w.id) }}
        planActivities={planActivities}
        team={{ options: await assignmentOptions(user), ...team }}
        workAreas={await listWorkAreas(true)}
        returnTo={safeReturnTo(sp.returnTo)}
      />
    </>
  );
}
