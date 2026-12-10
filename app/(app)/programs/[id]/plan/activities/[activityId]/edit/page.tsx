import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram } from "@/lib/data/programs";
import { activityTouchesUserSubs, getActivity, getPlan, planAccess, tagEditorProps, taggableOptions } from "@/lib/data/program-plans";
import { programWorkAreas } from "@/lib/data/work-areas";
import { areaTeamsFor, getProgramTeam } from "@/lib/data/program-assignments";
import { safeReturnTo } from "@/lib/format";
import { planTitle } from "@/lib/constants";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { ActivityForm } from "@/components/forms/plan-forms";
import { DeleteButton } from "@/components/client/action-button";

export const metadata = { title: "Edit plan activity" };

export default async function EditActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; activityId: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { id, activityId } = await params;
  const sp = await searchParams;
  assertUuid(id);
  assertUuid(activityId);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  const plan = await getPlan(id);
  const a = await getActivity(user, activityId);
  if (!plan || !a || a.program_id !== id) notFound();
  const back = `/programs/${id}?tab=plan`;
  if (p.is_archived) redirect(back);
  const access = await planAccess(user, id);
  // Sub-chapter leads may update progress only on activities tagged to their sub-chapter; they may always tag their own team.
  const progressAllowed = access.progressOnly && (await activityTouchesUserSubs(user, activityId));
  if (!access.editActivities && !access.tag) redirect(back);
  const mode = access.editActivities ? "full" : "progress";
  const editor = tagEditorProps(user, a.tags);
  const tagOptions = await taggableOptions(user);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name, href: `/programs/${id}` }, { label: planTitle(plan.duration_months), href: back }, { label: a.title }]}
        title={access.editActivities ? "Edit plan activity" : progressAllowed ? "Update activity progress" : "Tag your team"}
        description={`${p.name} – month ${a.month_no}`}
        actions={
          access.editActivities ? (
            <DeleteButton url={`/api/plan-activities/${activityId}`} what="activity" name={a.title} size="md" redirectTo={back} note="Its tags are removed too. Tasks already created from it are kept." />
          ) : undefined
        }
      />
      {mode === "progress" && !progressAllowed && (
        <p className="mb-4 max-w-3xl rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          This activity is not yet tagged to your chapter. Tag your team or its volunteers below; you can then also update the status and progress.
        </p>
      )}
      <ActivityForm
        programId={id}
        startMonth={plan.start_month}
        durationMonths={plan.duration_months}
        workAreas={await programWorkAreas(id)}
        initial={a}
        mode={mode}
        canTag={access.tag}
        tagOptions={tagOptions}
        areaTeams={areaTeamsFor(await getProgramTeam(user, id), new Set(tagOptions.people.map((x) => x.id)))}
        {...editor}
        returnTo={safeReturnTo(sp.returnTo)}
      />
    </>
  );
}
