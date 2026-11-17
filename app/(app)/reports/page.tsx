import { requireUser } from "@/lib/auth";
import { canManageUnit } from "@/lib/permissions";
import { ageComparison, ageSummary, type AgeLevel } from "@/lib/data/analytics";
import { taskReports } from "@/lib/data/tasks";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { VOLUNTEER_STATUSES, VOLUNTEER_STATUS_LABELS } from "@/lib/constants";
import { enumParam, qs, uuidParam } from "@/lib/page-helpers";
import { pct } from "@/lib/format";
import { Card, PageHeader, Table, Tabs, Td, Th } from "@/components/ui";
import { AgeChart } from "@/components/age-chart";
import { TaskTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { RowLink } from "@/components/client/row-link";

export const metadata = { title: "Reports & Analytics" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const report = enumParam(sp.report, ["age", "tasks"] as const) ?? "age";
  const level: AgeLevel = enumParam(sp.level, ["chapter", "sub_chapter"] as const) ?? "sub_chapter";
  const status = enumParam(sp.status, VOLUNTEER_STATUSES);
  const unit = { chapterId: uuidParam(sp.chapter), subChapterId: uuidParam(sp.sub) };
  const programId = uuidParam(sp.program);
  const units = await getUnitOptions(user, "read");
  const programs = await programOptions();
  const base: Record<string, string | undefined> = { ...sp };

  const unitFilters = [
    { name: "chapter", label: "Main chapters", type: "select" as const, resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
    { name: "sub", label: "Sub-chapters", type: "select" as const, dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
  ];

  let content: React.ReactNode;
  if (report === "age") {
    const filters = { ...unit, status, programId };
    const overall = await ageSummary(user, filters);
    const rows = await ageComparison(user, level, filters);
    const groupLabels = overall.buckets.map((b) => b.label);
    content = (
      <>
        <FilterBar
          fields={[
            ...unitFilters,
            { name: "status", label: "Volunteer statuses", type: "select", options: VOLUNTEER_STATUSES.map((s) => ({ value: s, label: VOLUNTEER_STATUS_LABELS[s] })) },
            { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
            { name: "level", label: "Compare by", type: "select", emptyLabel: "Compare by sub-chapter", options: [{ value: "chapter", label: "Compare by main chapter" }] },
          ]}
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Overall age distribution">
            <AgeChart summary={overall} />
          </Card>
          <Card title={`Comparison by ${level === "sub_chapter" ? "sub-chapter" : "main chapter"}`} className="lg:col-span-2" actions={<ExportButton entity="age" label="Export" extra={{ level }} />}>
            {rows.length === 0 ? (
              <p className="text-sm text-slate-500">No volunteers for these filters.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>{level === "sub_chapter" ? "Sub-chapter" : "Main chapter"}</Th>
                    {groupLabels.map((g) => <Th key={g} className="text-right">{g}</Th>)}
                    <Th className="text-right">With age</Th>
                    <Th className="text-right">No DOB</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <Td>
                        <span className="font-medium">{r.label}</span>
                        {r.parent && <div className="text-xs text-slate-400">{r.parent}</div>}
                      </Td>
                      {r.summary.buckets.map((b) => (
                        <Td key={b.label} className="text-right tabular-nums">
                          {b.count}
                          <div className="text-xs text-slate-400">{pct(b.count, r.summary.eligible)}</div>
                        </Td>
                      ))}
                      <Td className="text-right tabular-nums">{r.summary.eligible}</Td>
                      <Td className="text-right tabular-nums text-slate-500">{r.summary.missing}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
        {rows.length > 0 && (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <Card key={r.key} title={r.parent ? `${r.label} · ${r.parent}` : r.label}>
                <AgeChart summary={r.summary} compact />
              </Card>
            ))}
          </div>
        )}
        <p className="mt-4 text-xs text-slate-500">Ages are calculated from dates of birth on the day you view the report. Individual dates of birth are never shown in reports.</p>
      </>
    );
  } else {
    const rep = await taskReports(user, { ...unit, programId });
    content = (
      <>
        <FilterBar fields={[...unitFilters, { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) }]} />
        <div className="space-y-6">
          <Card title="Task completion by main chapter" actions={<ExportButton entity="tasks" label="Export tasks" />}>
            {rep.byChapter.length === 0 ? (
              <p className="text-sm text-slate-500">No tasks yet.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Main chapter</Th>
                    <Th className="text-right">Total</Th>
                    <Th className="text-right">Completed</Th>
                    <Th className="text-right">Open</Th>
                    <Th className="text-right">Overdue</Th>
                    <Th className="text-right">Completion rate</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rep.byChapter.map((r) => (
                    <RowLink key={r.chapter_id} href={`/chapters/${r.chapter_id}?tab=tasks`}>
                      <Td className="font-medium">{r.chapter_name}</Td>
                      <Td className="text-right tabular-nums">{r.total}</Td>
                      <Td className="text-right tabular-nums">{r.completed}</Td>
                      <Td className="text-right tabular-nums">{r.open}</Td>
                      <Td className={r.overdue ? "text-right font-medium tabular-nums text-red-600" : "text-right tabular-nums"}>{r.overdue}</Td>
                      <Td className="text-right tabular-nums">{pct(r.completed, r.total - r.cancelled)}</Td>
                    </RowLink>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
          <Card title={`Overdue tasks (${rep.overdue.length})`}><TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={rep.overdue} empty="Nothing overdue." /></Card>
          <Card title={`Unassigned open tasks (${rep.unassigned.length})`}><TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={rep.unassigned} empty="Every open task has an assignee." /></Card>
          <Card title={`Due in the next 14 days (${rep.upcoming.length})`}><TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={rep.upcoming} empty="No upcoming deadlines." /></Card>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Reports & Analytics" description="Age analytics and task reports calculated from live records." />
      <Tabs
        active={report}
        tabs={[
          { key: "age", label: "Age analytics", href: `/reports${qs({ chapter: base.chapter, sub: base.sub })}` },
          { key: "tasks", label: "Task reports", href: `/reports${qs({ chapter: base.chapter, sub: base.sub }, { report: "tasks" })}` },
        ]}
      />
      {content}
    </>
  );
}
