import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getDashboard } from "@/lib/data/analytics";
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
        description={filtered ? "Figures reflect the filters below." : "Live overview of IHHN international chapters, volunteers and activities."}
      />
      <FilterBar
        fields={[
          { name: "q", label: "Volunteer name", type: "text", placeholder: "Volunteer name…" },
          { name: "chapter", label: "Main chapters", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Sub-chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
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
        <StatCard label="Main chapters" value={k.chapters} href="/chapters" />
        <StatCard label="Sub-chapters" value={k.subChapters} href="/chapters" />
        <StatCard label="Volunteers" value={k.volunteers} href={`/volunteers${volQs}`} />
        <StatCard label="Active" value={k.active} tone="good" href={`/volunteers${qs(unit, { status: "active" })}`} />
        <StatCard label="Inactive / on leave" value={`${k.inactive} / ${k.onLeave}`} href={`/volunteers${qs(unit, { status: "inactive" })}`} />
        <StatCard label="Chapter leads" value={k.chapterLeads} href={`/leadership${unitQs}`} />
        <StatCard label="Sub-chapter leads" value={k.subChapterLeads} href={`/leadership${unitQs}`} />
        <StatCard label="Active tasks" value={k.openTasks} href={`/tasks${qs(unit, { status: "open" })}`} />
        <StatCard label="Overdue tasks" value={k.overdueTasks} tone={k.overdueTasks ? "warn" : "default"} href={`/tasks${qs(unit, { status: "overdue" })}`} />
        <StatCard label="Completed tasks" value={k.completedTasks} />
        <StatCard label="Programs supported" value={k.programs} href="/programs" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Volunteers by chapter"><BarList data={d.byChapter} emptyText="No volunteers yet – add or import volunteers." /></Card>
        <Card title="Age distribution" actions={<Link href={`/reports${unitQs}`} className="text-xs text-brand-700 hover:underline">Details</Link>}>
          <AgeChart summary={d.age} compact />
        </Card>
        <Card title="Program participation"><BarList data={d.byProgram} color="#14B8A6" emptyText="No volunteers linked to programs yet" /></Card>
        <Card title="Task status"><DonutChart data={d.taskStatus} size={150} centerLabel="tasks" emptyText="No tasks yet" /></Card>
        <Card title="Recent activity"><ActivityList items={d.recent} /></Card>
      </div>

      <div className="mt-6">
        <Card title="Chapter activity">
          {d.chapterActivity.length === 0 ? (
            <p className="text-sm text-slate-500">No tasks recorded for the selected filters.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Main chapter</Th>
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
