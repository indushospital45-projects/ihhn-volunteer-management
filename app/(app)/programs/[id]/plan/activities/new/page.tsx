import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram } from "@/lib/data/programs";
import { getPlan, planAccess, taggableOptions } from "@/lib/data/program-plans";
import { programWorkAreas } from "@/lib/data/work-areas";
import { areaTeamsFor, getProgramTeam } from "@/lib/data/program-assignments";
import { safeReturnTo } from "@/lib/format";
import { planTitle } from "@/lib/constants";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { ActivityForm } from "@/components/forms/plan-forms";

export const metadata = { title: "Add plan activity" };

export default async function NewActivityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ month?: string; returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  const plan = await getPlan(id);
  const access = await planAccess(user, id);
  if (!plan || !access.editActivities || p.is_archived) redirect(`/programs/${id}?tab=plan`);
  const month = Math.min(plan.duration_months, Math.max(1, Number(sp.month) || 1));
  const tagOptions = await taggableOptions(user);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name, href: `/programs/${id}` }, { label: planTitle(plan.duration_months), href: `/programs/${id}?tab=plan` }, { label: "Add activity" }]}
        title="Add plan activity"
        description={`${p.name} – ${planTitle(plan.duration_months)}`}
      />
      <ActivityForm
        programId={id}
        startMonth={plan.start_month}
        durationMonths={plan.duration_months}
        workAreas={await programWorkAreas(id)}
        defaultMonth={month}
        mode="full"
        canTag={access.tag}
        tagOptions={tagOptions}
        areaTeams={areaTeamsFor(await getProgramTeam(user, id), new Set(tagOptions.people.map((x) => x.id)))}
        initialTags={[]}
        readOnlyTags={[]}
        initialLabels={{}}
        returnTo={safeReturnTo(sp.returnTo)}
      />
    </>
  );
}
