import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram, listAssociations } from "@/lib/data/programs";
import { getProgramTeam, teamSummary } from "@/lib/data/program-assignments";
import { ProgramTeamCards, ProgramTeamSummary } from "@/components/program-team-views";
import { getUnitOptions } from "@/lib/data/units";
import { listVolunteers } from "@/lib/data/volunteers";
import { listTasks } from "@/lib/data/tasks";
import { recentActivity } from "@/lib/data/analytics";
import { programWorkAreas } from "@/lib/data/work-areas";
import { getPlan, listActivities, planAccess, planProgress, type ActivityRow } from "@/lib/data/program-plans";
import { canManageReference, canManageUnit, canTagUnit, canViewAdminNotes, canViewContactDetails, canWrite, canViewRatings } from "@/lib/permissions";
import { durationLabel, monthLabel, planMonthStart, planTitle } from "@/lib/constants";
import { formatPeriod } from "@/lib/format";
import { assertUuid, enumParam, uuidParam } from "@/lib/page-helpers";
import { Badge, Card, DetailList, DurationBadge, EmptyState, PageHeader, ProgressBar, StatCard, StatusBadge, Tabs, WorkAreaBadges } from "@/components/ui";
import { ActivityList, AssociationTable, TaskTable, VolunteerTable } from "@/components/tables";
import { PlanMonthGrid } from "@/components/plan-views";
import { LinkProgramButton } from "@/components/forms/program-forms";
import { EditLink } from "@/components/client/edit-link";
import { ActionButton, DeleteButton } from "@/components/client/action-button";
import { ExportButton } from "@/components/client/export-button";
import { FilterBar } from "@/components/client/filter-bar";

const TABS = ["overview", "plan", "team", "people", "history"] as const;

export default async function ProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  const tab = enumParam(sp.tab, TABS) ?? "overview";
  const admin = canManageReference(user);
  const areas = await programWorkAreas(id);
  const plan = await getPlan(id);
  const activities = plan ? await listActivities(user, { programId: id }) : [];
  const progress = planProgress(activities);
  const access = await planAccess(user, id);
  const writeUnits = canWrite(user) && !p.is_archived ? await getUnitOptions(user, "write") : null;
  const href = (t: string) => `/programs/${id}${t === "overview" ? "" : `?tab=${t}`}`;
  const months = p.duration_months;
  const title = planTitle(months);
  // "Team & work areas": volunteers per work area (volunteers outside the user's scope are only counted)
  const team = await getProgramTeam(user, id);
  const teamCount = team.volunteers + team.hiddenVolunteers;
  const editTeam = access.tag && canWrite(user) && !p.is_archived && areas.length > 0;

  let body: React.ReactNode = null;
  if (tab === "overview") {
    const links = await listAssociations(user, { programId: id });
    body = (
      <div className="space-y-6">
        <Card title="Details">
          <DetailList
            items={[
              { label: "Status", value: <StatusBadge status={p.status} /> },
              { label: "Program Duration", value: <DurationBadge months={months} /> },
              { label: "Period", value: p.start_date ? formatPeriod(p.start_date, p.end_date) : "No start date yet" },
              { label: "Work areas", value: <WorkAreaBadges areas={areas} empty="None selected" /> },
              { label: "Program plan", value: plan ? `${monthLabel(plan.start_month)} – ${monthLabel(planMonthStart(plan.start_month, months))} (${durationLabel(months)}) · ${progress.pct}% complete` : "Not set up" },
              ...(canViewAdminNotes(user) ? [{ label: "Admin Notes", value: p.admin_notes ? <span className="whitespace-pre-wrap">{p.admin_notes}</span> : "—" }] : []),
            ]}
          />
        </Card>
        <Card
          title={`Team & work areas (${teamSummary(team)})`}
          actions={editTeam && <EditLink href={`/programs/${id}/team/edit`} label={teamCount ? "Edit team" : "Assign volunteers"} />}
        >
          {areas.length === 0 ? (
            <EmptyState title="No work areas selected" description={admin ? "Edit the program to select its work areas, then assign volunteers to each one." : "An administrator selects the program's work areas."} />
          ) : (
            <ProgramTeamSummary team={team} href={href("team")} />
          )}
        </Card>
        <Card title="Participating affiliations & chapters">
          <AssociationTable rows={links} showProgram={false} manageable={(a) => canManageUnit(user, a.chapter_id, a.sub_chapter_id)} />
        </Card>
      </div>
    );
  } else if (tab === "plan") {
    body = <PlanTab />;
  } else if (tab === "team") {
    body = (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            {teamSummary(team)}
            {team.areas.some((a) => a.people.length + a.hidden === 0) && (
              <span className="font-medium text-amber-700"> · {team.areas.filter((a) => a.people.length + a.hidden === 0).length} unassigned</span>
            )}
          </p>
          <div className="flex gap-2">
            <ExportButton entity="programs" label="Export team" extra={{ program: id }} />
            {editTeam && <EditLink href={`/programs/${id}/team/edit`} label={teamCount ? "Edit team" : "Assign volunteers"} size="md" />}
          </div>
        </div>
        {areas.length === 0 ? (
          <EmptyState
            title="No work areas selected"
            description={admin ? "Edit the program to select its work areas, then assign volunteers to each one." : "An administrator selects the program's work areas first."}
            action={admin && !p.is_archived && <EditLink href={`/programs/${id}/edit`} label="Edit program" size="md" />}
          />
        ) : (
          <ProgramTeamCards team={team} showContacts={canViewContactDetails(user)} />
        )}
      </div>
    );
  } else if (tab === "people") {
    const volunteers = await listVolunteers(user, { programId: id }, { pageSize: 100 });
    const tasks = await listTasks(user, { programId: id }, { pageSize: 50 });
    body = (
      <div className="space-y-6">
        <Card title={`Volunteers supporting this program (${volunteers.total})`}>
          <VolunteerTable showRating={canViewRatings(user)} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={volunteers.rows} empty="No volunteers assigned yet. Assign them per work area on the Team tab." />
        </Card>
        <Card title="Related tasks">
          <TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={tasks.rows} />
        </Card>
      </div>
    );
  } else {
    body = (
      <Card title="History">
        <ActivityList items={await recentActivity(user, { entityType: ["program", "program_plan"], entityId: id, limit: 100 })} />
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name }]}
        title={<span className="flex items-center gap-2">{p.name} {p.is_archived && <Badge>Archived</Badge>}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={p.status} />
            <DurationBadge months={months} />
            {p.start_date && <span className="text-xs text-slate-500">{formatPeriod(p.start_date, p.end_date)}</span>}
            <WorkAreaBadges areas={areas} />
          </span>
        }
        actions={
          <>
            {writeUnits && writeUnits.chapters.length > 0 && <LinkProgramButton programId={id} units={writeUnits} />}
            {admin && <EditLink href={`/programs/${id}/edit`} label="Edit program" size="md" />}
            {admin && (
              <ActionButton
                url={`/api/programs/${id}`}
                body={{ is_archived: !p.is_archived }}
                label={p.is_archived ? "Restore" : "Archive"}
                success={p.is_archived ? "Program restored" : "Program archived"}
                confirm={p.is_archived ? undefined : { title: `Archive ${p.name}?`, message: "Archived programs are hidden from forms. Links, volunteers, the program plan and history are kept.", confirmLabel: "Archive", danger: true }}
              />
            )}
            {admin && (
              <DeleteButton
                url={`/api/programs/${id}`}
                what="program"
                name={p.name}
                size="md"
                redirectTo="/programs"
                deactivate={p.is_archived ? undefined : { url: `/api/programs/${id}`, body: { is_archived: true }, label: "Archive instead", success: "Program archived" }}
              />
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Linked units" value={p.units} href={href("overview")} />
        <StatCard label="Active volunteers" value={p.volunteers} href={href("people")} />
        <StatCard
          label="Plan complete"
          value={plan ? `${progress.pct}%` : "—"}
          hint={plan ? `${progress.completed}/${progress.total} activities${progress.overdue ? ` · ${progress.overdue} overdue` : ""}` : "No program plan yet"}
          tone={progress.overdue ? "warn" : progress.total && progress.pct === 100 ? "good" : "default"}
          href={href("plan")}
        />
        <StatCard label="Period" value={<span className="text-base">{formatPeriod(p.start_date, p.end_date)}</span>} hint={durationLabel(months)} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: href("overview") },
          { key: "plan", label: title, href: href("plan"), count: activities.length },
          { key: "team", label: "Team", href: href("team"), count: teamCount },
          { key: "people", label: "Volunteers & tasks", href: href("people"), count: p.volunteers },
          { key: "history", label: "History", href: href("history") },
        ]}
      />
      {body}
    </>
  );

  async function PlanTab() {
    if (!plan) {
      return (
        <EmptyState
          title={`No ${title} yet`}
          description={access.managePlan ? "Set the month the plan starts, then add activities month by month and tag the people responsible." : "An administrator can set up this program's plan."}
          action={access.managePlan && !p!.is_archived && <EditLink href={`/programs/${id}/plan/edit`} create label={`Set up ${title}`} size="md" />}
        />
      );
    }
    const waFilter = uuidParam(sp.work_area);
    const statusFilter = enumParam(sp.status, ["open", "overdue", "completed"] as const);
    const filtered = activities.filter(
      (a) =>
        !statusFilter ||
        (statusFilter === "overdue" ? a.is_overdue : statusFilter === "completed" ? a.status === "completed" : a.status === "not_started" || a.status === "in_progress"),
    );
    const subIds = new Set(user.subChapterIds);
    const touchesMySubs = (a: ActivityRow) => a.tags.some((t) => t.sub_chapter_id && subIds.has(t.sub_chapter_id));
    const myTags = (a: ActivityRow) => a.tags.some((t) => canTagUnit(user, t.chapter_id, t.sub_chapter_id));
    const editable = !p!.is_archived;
    const thisMonth = activities.filter((a) => a.is_current_month).length;
    return (
      <div className="space-y-5">
        <Card>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-slate-500">
                <span className="font-medium text-slate-700">{title}</span> · {monthLabel(plan.start_month)} – {monthLabel(planMonthStart(plan.start_month, months))} · {progress.total} activit{progress.total === 1 ? "y" : "ies"} · {thisMonth} this month
                {progress.overdue > 0 && <span className="font-medium text-rose-600"> · {progress.overdue} overdue</span>}
              </p>
              <div className="mt-2 max-w-xl">
                <p className="mb-1 text-xs font-medium text-slate-600">Overall {progress.pct}% complete</p>
                <ProgressBar value={progress.pct} tone={progress.overdue ? "warn" : progress.pct === 100 ? "good" : "brand"} showLabel={false} />
              </div>
              {plan.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{plan.notes}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <ExportButton entity="program-plan" extra={{ program: id }} />
              {access.managePlan && editable && <EditLink href={`/programs/${id}/plan/edit`} label="Edit plan" size="md" />}
              {access.editActivities && editable && <EditLink href={`/programs/${id}/plan/activities/new`} create label="Add activity" size="md" />}
            </div>
          </div>
        </Card>
        <FilterBar
          fields={[
            { name: "work_area", label: "Work areas", type: "select", options: areas.map((w) => ({ value: w.id, label: w.name })) },
            { name: "status", label: "Statuses", type: "select", options: [{ value: "open", label: "Open" }, { value: "overdue", label: "Overdue" }, { value: "completed", label: "Completed" }] },
          ]}
        />
        {activities.length === 0 && (
          <p className="rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm text-brand-800">
            The plan is set up. {access.editActivities ? "Use “Add activity” in a month to plan the work." : "Activities will appear here once they are added."}
          </p>
        )}
        <PlanMonthGrid
          programId={id}
          startMonth={plan.start_month}
          months={months}
          activities={filtered}
          workAreaFilter={waFilter}
          canAdd={access.editActivities && editable}
          perms={{
            canOpen: (a) => editable && (access.editActivities || access.tag),
            openLabel: (a) => (access.editActivities ? "Edit" : touchesMySubs(a) ? "Update progress" : "Tag my team"),
            canCreateTasks: (a) => editable && access.tag && (a.status === "not_started" || a.status === "in_progress") && myTags(a),
          }}
        />
        <p className="text-xs text-slate-500">
          Months are highlighted when current; overdue activities (past their due date, or past the month end without a due date, and not completed) are shown in red. Overall progress is the average of all activities except skipped ones.
        </p>
      </div>
    );
  }
}
