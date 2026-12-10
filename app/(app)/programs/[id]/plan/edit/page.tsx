import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram } from "@/lib/data/programs";
import { getPlan, listActivities } from "@/lib/data/program-plans";
import { canManagePlans } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { planTitle } from "@/lib/constants";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { PlanSetupForm } from "@/components/forms/plan-forms";
import { DeleteButton } from "@/components/client/action-button";

export const metadata = { title: "Program plan" };

export default async function EditPlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  if (!canManagePlans(user) || p.is_archived) redirect(`/programs/${id}?tab=plan`);
  const plan = await getPlan(id);
  const activities = plan ? (await listActivities(user, { programId: id })).length : 0;
  const title = planTitle(p.duration_months);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name, href: `/programs/${id}` }, { label: title, href: `/programs/${id}?tab=plan` }, { label: plan ? "Edit" : "Set up" }]}
        title={plan ? `Edit the ${p.name} plan` : `Set up the ${title} for ${p.name}`}
        description={p.start_date ? "The plan starts in the program's start month. Activities are then added month by month." : "Choose the month the plan starts. Activities are then added month by month."}
        actions={
          plan && activities === 0 ? (
            <DeleteButton url={`/api/programs/${id}/plan`} what="program plan" name={`the ${p.name} plan`} size="md" redirectTo={`/programs/${id}?tab=plan`} />
          ) : undefined
        }
      />
      <PlanSetupForm programId={id} durationMonths={p.duration_months} programStartDate={p.start_date} initial={plan ? { start_month: plan.start_month, notes: plan.notes, activities } : undefined} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
