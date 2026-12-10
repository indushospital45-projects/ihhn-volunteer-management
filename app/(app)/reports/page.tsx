import { requireUser } from "@/lib/auth";
import { canManageUnit, canViewRatings } from "@/lib/permissions";
import { ratingBreakdown, topRatedVolunteers } from "@/lib/data/ratings";
import { TopRatedList } from "@/components/rating-report";
import { ageComparison, ageSummary, programsPerWorkArea, volunteerProfileBreakdown, type AgeLevel } from "@/lib/data/analytics";
import { eventTotals, listEvents } from "@/lib/data/events";
import { EventKpis, EventTable } from "@/components/event-views";
import { listPrograms } from "@/lib/data/programs";
import { listWorkAreas, workAreasByProgram } from "@/lib/data/work-areas";
import { listActivities, planSummaries } from "@/lib/data/program-plans";
import { ActivityTable } from "@/components/plan-views";
import { BarList } from "@/components/charts";
import Link from "next/link";
import { taskReports } from "@/lib/data/tasks";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { VOLUNTEER_STATUSES, VOLUNTEER_STATUS_LABELS } from "@/lib/constants";
import { dateParam, enumParam, qs, uuidParam } from "@/lib/page-helpers";
import { pct } from "@/lib/format";
import { Card, DurationBadge, PageHeader, ProgressBar, StatusBadge, Table, Tabs, Td, Th, WorkAreaBadges } from "@/components/ui";
import { AgeChart } from "@/components/age-chart";
import { TaskTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { RowLink } from "@/components/client/row-link";

export const metadata = { title: "Reports & Analytics" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const report = enumParam(sp.report, ["age", "volunteers", "events", "tasks", "programs"] as const) ?? "age";
  const level: AgeLevel = enumParam(sp.level, ["chapter", "sub_chapter"] as const) ?? "sub_chapter";
  const status = enumParam(sp.status, VOLUNTEER_STATUSES);
  const unit = { chapterId: uuidParam(sp.chapter), subChapterId: uuidParam(sp.sub) };
  const programId = uuidParam(sp.program);
  const units = await getUnitOptions(user, "read");
  const programs = await programOptions();
  const base: Record<string, string | undefined> = { ...sp };

  const unitFilters = [
    { name: "chapter", label: "Affiliations", type: "select" as const, resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
    { name: "sub", label: "Chapters", type: "select" as const, dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
  ];

  let content: React.ReactNode;
  if (report === "volunteers") {
    const filters = { ...unit, status, programId };
    const p = await volunteerProfileBreakdown(user, filters);
    // star ratings: administrators and leads only (internal)
    const showRatings = canViewRatings(user);
    const byRating = showRatings ? await ratingBreakdown(user, filters) : [];
    const top = showRatings ? await topRatedVolunteers(user, filters, 10) : [];
    const link = (key: string, value: string) => `/volunteers${qs({ chapter: unit.chapterId, sub: unit.subChapterId, status }, { [key]: value || null })}`;
    content = (
      <>
        <FilterBar
          fields={[
            ...unitFilters,
            { name: "status", label: "Volunteer statuses", type: "select", options: VOLUNTEER_STATUSES.map((s) => ({ value: s, label: VOLUNTEER_STATUS_LABELS[s] })) },
            { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
          ]}
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Volunteers by category">
            <BarList data={p.byCategory.map((d) => ({ ...d, href: d.key ? link("category", d.key) : undefined }))} color="#1B2A6B" emptyText="No volunteers yet" />
            <p className="mt-3 text-xs text-slate-500">A volunteer can be in several categories.</p>
          </Card>
          <Card title="Volunteers by support area"><BarList data={p.bySupportArea.map((d) => ({ ...d, href: d.key ? link("support_area", d.key) : undefined }))} emptyText="No volunteers yet" /></Card>
          <Card title="Volunteers by hours per week"><BarList data={p.byHours.map((d) => ({ ...d, href: d.key ? link("hours", d.key) : undefined }))} color="#14B8A6" emptyText="No volunteers yet" /></Card>
          <Card title="Volunteers by preferred format"><BarList data={p.byFormat.map((d) => ({ ...d, href: d.key ? link("format", d.key) : undefined }))} color="#8B5CF6" emptyText="No volunteers yet" /></Card>
        </div>
        {showRatings && (
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card title="Volunteers by star rating">
              <BarList data={byRating.map((d) => ({ ...d, href: d.key === "5" || d.key === "none" ? link("rating", d.key) : undefined }))} color="#F59E0B" emptyText="No volunteers yet" />
              <p className="mt-3 text-xs text-slate-500">By each volunteer's most recent rating.</p>
            </Card>
            <Card title="Top-rated volunteers" className="lg:col-span-2" actions={<Link href={link("sort", "rating") + "&dir=desc"} className="text-xs text-brand-700 hover:underline">All by rating</Link>}>
              <TopRatedList rows={top} />
            </Card>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">"Not provided" counts older volunteers whose profile is incomplete.</p>
      </>
    );
  } else if (report === "events") {
    const ef = { ...unit, from: dateParam(sp.from), to: dateParam(sp.to) };
    const totals = await eventTotals(user, ef);
    const events = await listEvents(user, ef, 500);
    content = (
      <>
        <FilterBar fields={[...unitFilters, { name: "from", label: "Date from", type: "date" }, { name: "to", label: "Date to", type: "date" }]} />
        <EventKpis totals={totals} />
        <Card title={`Events (${totals.events})`} actions={<ExportButton entity="events" label="Export" />}>
          <EventTable user={user} rows={events} empty="No events for these filters." />
        </Card>
      </>
    );
  } else if (report === "age") {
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
            { name: "level", label: "Compare by", type: "select", emptyLabel: "Compare by chapter", options: [{ value: "chapter", label: "Compare by affiliation" }] },
          ]}
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Overall age distribution">
            <AgeChart summary={overall} />
          </Card>
          <Card title={`Comparison by ${level === "sub_chapter" ? "chapter" : "affiliation"}`} className="lg:col-span-2" actions={<ExportButton entity="age" label="Export" extra={{ level }} />}>
            {rows.length === 0 ? (
              <p className="text-sm text-slate-500">No volunteers for these filters.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>{level === "sub_chapter" ? "Chapter" : "Affiliation"}</Th>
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
  } else if (report === "programs") {
    const workAreaId = uuidParam(sp.work_area);
    const perArea = await programsPerWorkArea(user, { ...unit, programId });
    const allAreas = await listWorkAreas(true);
    const progs = (await listPrograms(user, { workAreaId })).filter((p) => !programId || p.id === programId);
    const areas = await workAreasByProgram(progs.map((p) => p.id));
    const plans = await planSummaries(progs.map((p) => p.id));
    const overdue = (await listActivities(user, { taggedInScope: true, chapterId: unit.chapterId, subChapterId: unit.subChapterId, programId })).filter(
      (a) => a.is_overdue && (!workAreaId || a.work_area_id === workAreaId),
    );
    content = (
      <>
        <FilterBar
          fields={[
            ...unitFilters,
            { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
            { name: "work_area", label: "Work areas", type: "select", options: allAreas.map((w) => ({ value: w.id, label: w.name })) },
          ]}
        />
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Programs per work area">
            <BarList data={perArea.map((r) => ({ label: r.label, value: r.value, href: `/programs?work_area=${r.id}` }))} color="#0D9488" emptyText="No programs have work areas yet" />
          </Card>
          <Card title="Work area summary" className="lg:col-span-2" actions={<ExportButton entity="programs" label="Export programs" />}>
            <Table>
              <thead><tr><Th>Work area</Th><Th className="text-right">Programs</Th><Th>Status</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {perArea.map((r) => (
                  <RowLink key={r.id} href={`/programs?work_area=${r.id}`}>
                    <Td className="font-medium">{r.label}</Td>
                    <Td className="text-right tabular-nums">{r.value}</Td>
                    <Td>{r.is_active ? <StatusBadge status="active" /> : <StatusBadge status="inactive" />}</Td>
                  </RowLink>
                ))}
              </tbody>
            </Table>
          </Card>
        </div>
        <div className="mt-6 space-y-6">
          <Card title="Program plan progress by program" actions={<ExportButton entity="program-plan" label="Export plan activities" />}>
            {progs.length === 0 ? (
              <p className="text-sm text-slate-500">No programs for these filters.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Program</Th>
                    <Th>Duration</Th>
                    <Th>Work areas</Th>
                    <Th className="text-right">Activities</Th>
                    <Th className="text-right">Completed</Th>
                    <Th className="text-right">Overdue</Th>
                    <Th className="min-w-[10rem]">% complete</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {progs.map((p) => {
                    const pl = plans.get(p.id);
                    return (
                      <RowLink key={p.id} href={`/programs/${p.id}?tab=plan`}>
                        <Td><Link href={`/programs/${p.id}?tab=plan`} className="font-medium text-brand-700 hover:underline">{p.name}</Link></Td>
                        <Td><DurationBadge months={p.duration_months} /></Td>
                        <Td className="max-w-[18rem]"><WorkAreaBadges areas={areas.get(p.id) ?? []} max={3} empty={<span className="text-xs text-slate-400">—</span>} /></Td>
                        <Td className="text-right tabular-nums">{pl?.activities ?? 0}</Td>
                        <Td className="text-right tabular-nums">{pl?.completed ?? 0}</Td>
                        <Td className={pl?.overdue ? "text-right font-medium tabular-nums text-red-600" : "text-right tabular-nums"}>{pl?.overdue ?? 0}</Td>
                        <Td>{pl && pl.activities ? <ProgressBar value={pl.pct} tone={pl.overdue ? "warn" : pl.pct === 100 ? "good" : "brand"} /> : <span className="text-xs text-slate-400">No plan activities</span>}</Td>
                      </RowLink>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
          <Card title={`Overdue plan activities in your scope (${overdue.length})`}>
            <ActivityTable rows={overdue} empty="No overdue plan activities." />
          </Card>
        </div>
      </>
    );
  } else {
    const rep = await taskReports(user, { ...unit, programId });
    content = (
      <>
        <FilterBar fields={[...unitFilters, { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) }]} />
        <div className="space-y-6">
          <Card title="Task completion by affiliation" actions={<ExportButton entity="tasks" label="Export tasks" />}>
            {rep.byChapter.length === 0 ? (
              <p className="text-sm text-slate-500">No tasks yet.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Affiliation</Th>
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
      <PageHeader title="Reports & Analytics" description="Age analytics, volunteer profiles, events, task reports and program plan reports calculated from live records." />
      <Tabs
        active={report}
        tabs={[
          { key: "age", label: "Age analytics", href: `/reports${qs({ chapter: base.chapter, sub: base.sub })}` },
          { key: "volunteers", label: "Volunteer profiles", href: `/reports${qs({ chapter: base.chapter, sub: base.sub }, { report: "volunteers" })}` },
          { key: "events", label: "Events", href: `/reports${qs({ chapter: base.chapter, sub: base.sub }, { report: "events" })}` },
          { key: "tasks", label: "Task reports", href: `/reports${qs({ chapter: base.chapter, sub: base.sub }, { report: "tasks" })}` },
          { key: "programs", label: "Programs & work areas", href: `/reports${qs({ chapter: base.chapter, sub: base.sub }, { report: "programs" })}` },
        ]}
      />
      {content}
    </>
  );
}
