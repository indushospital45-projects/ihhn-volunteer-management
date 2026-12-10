import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getDashboard, programsPerWorkArea, volunteerProfileBreakdown } from "@/lib/data/analytics";
import { ratingBreakdown, topRatedVolunteers } from "@/lib/data/ratings";
import { canViewRatings } from "@/lib/permissions";
import { TopRatedList } from "@/components/rating-report";
import { listActivities } from "@/lib/data/program-plans";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { TASK_STATUSES, TASK_STATUS_LABELS, VOLUNTEER_STATUSES, VOLUNTEER_STATUS_LABELS } from "@/lib/constants";
import { dateParam, enumParam, qs, strParam, uuidParam } from "@/lib/page-helpers";
import { Card, PageHeader, StatCard, Table, Td, Th } from "@/components/ui";
import { BarList, DonutChart } from "@/components/charts";
import { AgeChart } from "@/components/age-chart";
import { ActivityList } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const f = {
    chapterId: uuidParam(sp.chapter),
    subChapterId: uuidParam(sp.sub),
    q: strParam(sp.q),
    status: enumParam(sp.status, VOLUNTEER_STATUSES),
    designation: strParam(sp.designation),
    programId: uuidParam(sp.program),
    taskStatus: enumParam(sp.taskStatus, ["open", "overdue", "unassigned", ...TASK_STATUSES] as const),
    from: dateParam(sp.from),
    to: dateParam(sp.to),
  };
  const d = await getDashboard(user, f);
  const perArea = await programsPerWorkArea(user, f);
  const profile = await volunteerProfileBreakdown(user, f);
  // star ratings: administrators and leads only (internal)
  const showRatings = canViewRatings(user);
  const byRating = showRatings ? await ratingBreakdown(user, f) : [];
  const topRated = showRatings ? await topRatedVolunteers(user, f, 5) : [];
  // plan activities tagged to people / teams in scope that are overdue or due this month
  const attention = await listActivities(user, { attention: true, taggedInScope: true, chapterId: f.chapterId, subChapterId: f.subChapterId });
  const planOverdue = attention.filter((a) => a.is_overdue).length;
  const units = await getUnitOptions(user, "read");
  const programs = await programOptions();
  const k = d.kpis;
  const unit = { chapter: f.chapterId, sub: f.subChapterId };
  const unitQs = qs(unit);
  const volQs = qs({ chapter: f.chapterId, sub: f.subChapterId, q: f.q, designation: f.designation, program: f.programId, from: f.from, to: f.to });
  const filtered = Object.values(f).some(Boolean);

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description={filtered ? "Figures reflect the filters below." : "Live overview of IHHN affiliations, chapters, volunteers and activities."}
      />
      <FilterBar
        fields={[
          { name: "q", label: "Volunteer name", type: "text", placeholder: "Volunteer name…" },
          { name: "chapter", label: "Affiliations", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
          { name: "status", label: "Volunteer statuses", type: "select", options: VOLUNTEER_STATUSES.map((s) => ({ value: s, label: VOLUNTEER_STATUS_LABELS[s] })) },
          { name: "designation", label: "Role / designation", type: "text", placeholder: "Role / designation…" },
          { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
          {
            name: "taskStatus",
            label: "Task statuses",
            type: "select",
            options: [{ value: "open", label: "Open" }, { value: "overdue", label: "Overdue" }, { value: "unassigned", label: "Unassigned" }, ...TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] }))],
          },
          { name: "from", label: "From", type: "date" },
          { name: "to", label: "To", type: "date" },
        ]}
      />
      {(f.from || f.to) && <p className="-mt-2 mb-4 text-xs text-slate-500">Date range applies to volunteer start dates and task due dates.</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Affiliations" value={k.chapters} href="/chapters" />
        <StatCard label="Chapters" value={k.subChapters} href="/chapters" />
        <StatCard label="Volunteers" value={k.volunteers} href={`/volunteers${volQs}`} />
        <StatCard label="Active" value={k.active} tone="good" href={`/volunteers${qs(unit, { status: "active" })}`} />
        <StatCard label="Inactive / on leave" value={`${k.inactive} / ${k.onLeave}`} href={`/volunteers${qs(unit, { status: "inactive" })}`} />
        <StatCard label="Affiliation leads" value={k.chapterLeads} href={`/management${unitQs}`} />
        <StatCard label="Chapter leads" value={k.subChapterLeads} href={`/management${unitQs}`} />
        <StatCard label="Active tasks" value={k.openTasks} href={`/tasks${qs(unit, { status: "open" })}`} />
        <StatCard label="Overdue tasks" value={k.overdueTasks} tone={k.overdueTasks ? "warn" : "default"} href={`/tasks${qs(unit, { status: "overdue" })}`} />
        <StatCard label="Completed tasks" value={k.completedTasks} />
        <StatCard label="Programs supported" value={k.programs} href="/programs" />
        <StatCard
          label="Plan activities this month"
          value={attention.length - planOverdue}
          hint={planOverdue ? `${planOverdue} overdue` : "None overdue"}
          tone={planOverdue ? "warn" : "default"}
          href="/reports?report=programs"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Volunteers by affiliation"><BarList data={d.byChapter} emptyText="No volunteers yet – add or import volunteers." /></Card>
        <Card title="Age distribution" actions={<Link href={`/reports${unitQs}`} className="text-xs text-brand-700 hover:underline">Details</Link>}>
          <AgeChart summary={d.age} compact />
        </Card>
        <Card title="Program participation"><BarList data={d.byProgram} color="#14B8A6" emptyText="No volunteers linked to programs yet" /></Card>
        <Card title="Task status"><DonutChart data={d.taskStatus} size={150} centerLabel="tasks" emptyText="No tasks yet" /></Card>
        <Card title="Programs per work area" actions={<Link href="/reports?report=programs" className="text-xs text-brand-700 hover:underline">Details</Link>}>
          <BarList data={perArea.filter((r) => r.value > 0).map((r) => ({ label: r.label, value: r.value, href: `/programs?work_area=${r.id}` }))} color="#0D9488" emptyText="No programs have work areas yet" />
        </Card>
        <Card title="Volunteers by category" actions={<Link href={`/reports${qs(unit, { report: "volunteers" })}`} className="text-xs text-brand-700 hover:underline">Details</Link>}>
          <BarList
            data={profile.byCategory.map((r) => ({ ...r, href: r.key ? `/volunteers${qs(unit, { category: r.key })}` : undefined }))}
            color="#1B2A6B"
            emptyText="No volunteers yet"
          />
          <p className="mt-3 text-xs text-slate-500">A volunteer can be in several categories.</p>
        </Card>
        <Card title="Volunteers by support area" actions={<Link href={`/reports${qs(unit, { report: "volunteers" })}`} className="text-xs text-brand-700 hover:underline">Details</Link>}>
          <BarList data={profile.bySupportArea} color="#3B5EEB" emptyText="No volunteers yet" />
        </Card>
        <Card title="Volunteers by hours per week"><BarList data={profile.byHours} color="#14B8A6" emptyText="No volunteers yet" /></Card>
        <Card title="Volunteers by preferred format"><BarList data={profile.byFormat} color="#8B5CF6" emptyText="No volunteers yet" /></Card>
        {showRatings && (
          <Card title="Volunteers by star rating" actions={<Link href={`/reports${qs(unit, { report: "volunteers" })}`} className="text-xs text-brand-700 hover:underline">Details</Link>}>
            <BarList data={byRating.map((r) => ({ ...r, href: r.key === "5" || r.key === "none" ? `/volunteers${qs(unit, { rating: r.key })}` : undefined }))} color="#F59E0B" emptyText="No volunteers yet" />
          </Card>
        )}
        {showRatings && (
          <Card title="Top-rated volunteers" actions={<Link href={`/volunteers${qs(unit, { sort: "rating", dir: "desc" })}`} className="text-xs text-brand-700 hover:underline">All</Link>}>
            <TopRatedList rows={topRated} compact />
          </Card>
        )}
        <Card title="Recent activity"><ActivityList items={d.recent} /></Card>
      </div>

      <div className="mt-6">
        <Card title="Affiliation activity">
          {d.chapterActivity.length === 0 ? (
            <p className="text-sm text-slate-500">No tasks recorded for the selected filters.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Affiliation</Th>
                  <Th className="text-right">Volunteers</Th>
                  <Th className="text-right">Open tasks</Th>
                  <Th className="text-right">Overdue</Th>
                  <Th className="text-right">Completed</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.chapterActivity.map((r) => (
                  <tr key={r.chapter}>
                    <Td className="font-medium">{r.chapter}</Td>
                    <Td className="text-right tabular-nums">{r.volunteers}</Td>
                    <Td className="text-right tabular-nums">{r.open}</Td>
                    <Td className={r.overdue ? "text-right font-medium tabular-nums text-red-600" : "text-right tabular-nums"}>{r.overdue}</Td>
                    <Td className="text-right tabular-nums">{r.completed}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
