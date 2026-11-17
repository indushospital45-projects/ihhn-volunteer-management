import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSubChapter } from "@/lib/data/units";
import { listLeadership, listRoles } from "@/lib/data/leadership";
import { listVolunteers, volunteerOptions } from "@/lib/data/volunteers";
import { listTasks } from "@/lib/data/tasks";
import { listAssociations, programOptions } from "@/lib/data/programs";
import { getDashboard, recentActivity } from "@/lib/data/analytics";
import { canManageChapter, canManageSubChapter, canManageUnit } from "@/lib/permissions";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, Card, DetailList, LinkButton, PageHeader, StatCard, Tabs } from "@/components/ui";
import { ActivityList, AssociationTable, LeadershipTable, TaskTable, VolunteerTable } from "@/components/tables";
import { AgeChart } from "@/components/age-chart";
import { BarList } from "@/components/charts";
import { SubChapterActions } from "@/components/unit-views";
import { AssignLeaderButton } from "@/components/forms/leadership-forms";
import { LinkProgramButton } from "@/components/forms/program-forms";
import { ActionButton } from "@/components/client/action-button";

const TABS = ["overview", "leadership", "team", "programs", "tasks", "age", "activity"] as const;

export default async function SubChapterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const sub = await getSubChapter(user, id);
  if (!sub) notFound();
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as (typeof TABS)[number]) : "overview";
  const manage = canManageSubChapter(user, sub.chapter_id, id);
  const manageParent = canManageChapter(user, sub.chapter_id);
  const dash = await getDashboard(user, { subChapterId: id });
  const href = (t: string) => `/sub-chapters/${id}${t === "overview" ? "" : `?tab=${t}`}`;

  let body: React.ReactNode = null;
  if (tab === "overview") {
    const leaders = await listLeadership(user, { subChapterId: id, status: "active" });
    body = (
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Sub-chapter information" className="lg:col-span-2">
          <DetailList
            items={[
              { label: "Main chapter", value: <Link className="text-brand-700 hover:underline" href={`/chapters/${sub.chapter_id}`}>{sub.chapter_name}</Link> },
              { label: "City", value: sub.city ?? "—" },
              { label: "Started", value: sub.established_year ?? "—" },
              { label: "Email", value: sub.email ? <a className="text-brand-700 hover:underline" href={`mailto:${sub.email}`}>{sub.email}</a> : "—" },
              { label: "Phone", value: sub.phone ?? "—" },
              { label: "Programs supported", value: dash.kpis.programs },
              { label: "Description", value: sub.description ?? "—" },
            ]}
          />
        </Card>
        <Card title="Current leadership">
          {leaders.length === 0 ? (
            <p className="text-sm text-slate-500">No lead assigned.</p>
          ) : (
            <ul className="space-y-3">
              {leaders.map((l) => (
                <li key={l.id} className="text-sm">
                  <Link href={`/volunteers/${l.volunteer_id}`} className="font-medium text-brand-700 hover:underline">{l.volunteer_name}</Link>
                  <div className="text-xs text-slate-500">{l.role_name} since {l.start_date}</div>
                  <div className="text-xs text-slate-500">{l.email ?? ""} {l.phone ? `· ${l.phone_code ?? ""} ${l.phone}` : ""}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Age distribution"><AgeChart summary={dash.age} compact /></Card>
        <Card title="Program participation"><BarList data={dash.byProgram} emptyText="No volunteers linked to programs" /></Card>
        <Card title="Recent activity"><ActivityList items={dash.recent} /></Card>
      </div>
    );
  } else if (tab === "leadership") {
    const rows = await listLeadership(user, { subChapterId: id });
    const roles = await listRoles();
    const vols = await volunteerOptions(user, { subChapterId: id });
    body = (
      <Card title="Leadership – current and past" actions={manage && <AssignLeaderButton roles={roles} volunteers={vols} fixed={{ chapterId: sub.chapter_id, subChapterId: id }} />}>
        <LeadershipTable rows={rows} showUnit={false} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} />
      </Card>
    );
  } else if (tab === "team") {
    const data = await listVolunteers(user, { subChapterId: id }, { pageSize: 100 });
    body = (
      <Card
        title={`Team members (${data.total})`}
        actions={
          <div className="flex gap-2">
            <LinkButton href={`/volunteers?chapter=${sub.chapter_id}&sub=${id}`} variant="secondary">Open in directory</LinkButton>
            {manage && <LinkButton href={`/volunteers/new?chapter=${sub.chapter_id}&sub=${id}`}>Add volunteer</LinkButton>}
          </div>
        }
      >
        <VolunteerTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} showUnit={false} empty="No team members yet." />
      </Card>
    );
  } else if (tab === "programs") {
    const rows = await listAssociations(user, { subChapterId: id });
    const programs = await programOptions();
    body = (
      <Card title="Programs supported" actions={manage && <LinkProgramButton programs={programs} fixed={{ chapterId: sub.chapter_id, subChapterId: id }} />}>
        <AssociationTable rows={rows} showUnit={false} manageable={(a) => canManageUnit(user, a.chapter_id, a.sub_chapter_id)} />
      </Card>
    );
  } else if (tab === "tasks") {
    const data = await listTasks(user, { subChapterId: id }, { pageSize: 100 });
    body = (
      <Card title={`Tasks & activities (${data.total})`} actions={manage && <LinkButton href={`/tasks/new?chapter=${sub.chapter_id}&sub=${id}`}>New task</LinkButton>}>
        <TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} showUnit={false} />
      </Card>
    );
  } else if (tab === "age") {
    body = (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Age distribution"><AgeChart summary={dash.age} /></Card>
        <Card title="Breakdown">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1">Age group</th><th className="py-1 text-right">Volunteers</th><th className="py-1 text-right">Share</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {dash.age.buckets.map((b) => (
                <tr key={b.label}><td className="py-1.5">{b.label}</td><td className="py-1.5 text-right tabular-nums">{b.count}</td><td className="py-1.5 text-right tabular-nums">{dash.age.eligible ? Math.round((b.count / dash.age.eligible) * 1000) / 10 : 0}%</td></tr>
              ))}
              <tr className="text-slate-500"><td className="py-1.5">Age not provided</td><td className="py-1.5 text-right tabular-nums">{dash.age.missing}</td><td /></tr>
              {dash.age.outside > 0 && <tr className="text-slate-500"><td className="py-1.5">Outside age groups</td><td className="py-1.5 text-right tabular-nums">{dash.age.outside}</td><td /></tr>}
            </tbody>
          </table>
        </Card>
      </div>
    );
  } else {
    body = (
      <Card title="Activity history">
        <ActivityList items={await recentActivity(user, { subChapterId: id, limit: 100 })} />
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: sub.chapter_name, href: `/chapters/${sub.chapter_id}` }, { label: sub.name }]}
        title={<span className="flex items-center gap-2">{sub.name} {!sub.is_active && <Badge>Inactive</Badge>}</span>}
        description={`Sub-chapter of ${sub.chapter_name}`}
        actions={
          <>
            {manageParent && sub.is_active && (
              <ActionButton
                url={`/api/sub-chapters/${id}`}
                body={{ is_active: !sub.is_active }}
                label={sub.is_active ? "Deactivate" : "Reactivate"}
                success={sub.is_active ? "Sub-chapter deactivated" : "Sub-chapter reactivated"}
                confirm={sub.is_active ? { title: `Deactivate ${sub.name}?`, message: "Volunteers must be moved or deactivated first. History is kept.", confirmLabel: "Deactivate", danger: true } : undefined}
              />
            )}
            <SubChapterActions user={user} s={sub} view={false} redirectTo={`/chapters/${sub.chapter_id}?tab=sub-chapters`} />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Team members" value={dash.kpis.volunteers} hint={`${dash.kpis.active} active`} href={href("team")} />
        <StatCard label="Leads" value={dash.kpis.subChapterLeads} href={href("leadership")} />
        <StatCard label="Programs" value={dash.kpis.programs} href={href("programs")} />
        <StatCard label="Open tasks" value={dash.kpis.openTasks} hint={`${dash.kpis.overdueTasks} overdue`} tone={dash.kpis.overdueTasks ? "warn" : "default"} href={href("tasks")} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: href("overview") },
          { key: "leadership", label: "Leadership", href: href("leadership") },
          { key: "team", label: "Team members", href: href("team"), count: dash.kpis.volunteers },
          { key: "programs", label: "Programs", href: href("programs") },
          { key: "tasks", label: "Tasks & activities", href: href("tasks"), count: dash.kpis.openTasks },
          { key: "age", label: "Age analytics", href: href("age") },
          { key: "activity", label: "Activity history", href: href("activity") },
        ]}
      />
      {body}
    </>
  );
}
