import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listPrograms } from "@/lib/data/programs";
import { listWorkAreas, workAreasByProgram } from "@/lib/data/work-areas";
import { planSummaries } from "@/lib/data/program-plans";
import { canManageReference } from "@/lib/permissions";
import { durationLabel, PROGRAM_DURATIONS, PROGRAM_STATUSES, PROGRAM_STATUS_LABELS } from "@/lib/constants";
import { enumParam, qs, strParam, uuidParam } from "@/lib/page-helpers";
import { formatPeriod } from "@/lib/format";
import { Badge, CardGrid, DurationBadge, EmptyState, PageHeader, ProgressBar, RecordCard, StatusBadge, Table, Td, Th, ViewToggle, WorkAreaBadges } from "@/components/ui";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { EditLink } from "@/components/client/edit-link";
import { DeleteButton } from "@/components/client/action-button";
import { RowLink } from "@/components/client/row-link";

export const metadata = { title: "Programs" };

const DURATION_VALUES = PROGRAM_DURATIONS.map(String);

export default async function ProgramsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const archived = sp.archived === "1";
  const view = sp.view === "grid" ? "grid" : "list";
  const workAreaId = uuidParam(sp.work_area);
  const duration = enumParam(sp.duration, DURATION_VALUES);
  const rows = await listPrograms(user, { includeArchived: archived, q: strParam(sp.q), status: enumParam(sp.status, PROGRAM_STATUSES), workAreaId, duration: duration ? Number(duration) : null });
  const areas = await workAreasByProgram(rows.map((r) => r.id));
  const plans = await planSummaries(rows.map((r) => r.id));
  const allAreas = await listWorkAreas(true);
  const admin = canManageReference(user);
  const base = { q: sp.q, status: sp.status, work_area: sp.work_area, duration: sp.duration, archived: sp.archived };
  const filtered = !!(sp.q || sp.status || workAreaId || duration);

  /** "5 of 7" work areas with at least one active volunteer */
  const staffedText = (p: { staffed_areas: number; total_areas: number }) => (p.total_areas ? `${p.staffed_areas} of ${p.total_areas}` : "—");

  const actions = (id: string, name: string, isArchived: boolean) =>
    admin && (
      <div className="flex justify-end gap-1">
        <EditLink href={`/programs/${id}/edit`} iconOnly={view === "grid"} />
        <DeleteButton
          url={`/api/programs/${id}`}
          what="program"
          name={name}
          iconOnly
          deactivate={isArchived ? undefined : { url: `/api/programs/${id}`, body: { is_archived: true }, label: "Archive instead", success: "Program archived" }}
        />
      </div>
    );

  return (
    <>
      <PageHeader
        title="Programs"
        description="IHHN programs, their duration, work areas and plans, and the affiliations and chapters that support them."
        actions={
          <>
            <Link href={`/programs${qs({ ...base, archived: archived ? null : "1" }, { view: view === "grid" ? "grid" : null })}`} className="text-sm text-brand-700 hover:underline">
              {archived ? "Hide archived" : "Show archived"}
            </Link>
            <ExportButton entity="programs" />
            {admin && <EditLink href="/programs/new" create label="New program" size="md" />}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Program or assigned volunteer…" },
          { name: "status", label: "Statuses", type: "select", options: PROGRAM_STATUSES.map((s) => ({ value: s, label: PROGRAM_STATUS_LABELS[s] })) },
          { name: "duration", label: "Duration", type: "select", options: PROGRAM_DURATIONS.map((n) => ({ value: String(n), label: durationLabel(n) })) },
          {
            name: "work_area",
            label: "Work areas",
            type: "select",
            options: allAreas.map((w) => ({ value: w.id, label: w.is_active ? w.name : `${w.name} (deactivated)` })),
          },
        ]}
      />
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{rows.length} program{rows.length === 1 ? "" : "s"}</p>
        <ViewToggle view={view} gridHref={`/programs${qs(base, { view: "grid" })}`} listHref={`/programs${qs(base)}`} />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title={filtered ? "No programs match these filters" : "No programs yet"}
          description={filtered ? "Try clearing a filter." : admin ? "Create the programs your affiliations support, then link them to affiliations and chapters." : "Programs are created by administrators."}
        />
      ) : view === "grid" ? (
        <CardGrid>
          {rows.map((p) => {
            const pl = plans.get(p.id);
            return (
              <RecordCard
                key={p.id}
                href={`/programs/${p.id}`}
                title={p.name}
                muted={p.is_archived}
                badge={p.is_archived ? <Badge>Archived</Badge> : <StatusBadge status={p.status} />}
                subtitle={p.start_date ? formatPeriod(p.start_date, p.end_date) : undefined}
                meta={
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <DurationBadge months={p.duration_months} />
                      <WorkAreaBadges areas={areas.get(p.id) ?? []} max={4} empty={<span className="text-xs text-slate-400">No work areas selected</span>} />
                    </div>
                    {pl && pl.activities > 0 && (
                      <div>
                        <p className="mb-1 text-xs text-slate-500">
                          Program plan · {pl.completed}/{pl.activities} done{pl.overdue > 0 && <span className="font-medium text-rose-600"> · {pl.overdue} overdue</span>}
                        </p>
                        <ProgressBar value={pl.pct} tone={pl.overdue ? "warn" : pl.pct === 100 ? "good" : "brand"} />
                      </div>
                    )}
                  </div>
                }
                stats={[
                  { label: "units", value: p.units },
                  { label: "volunteers", value: p.volunteers },
                  { label: "areas staffed", value: staffedText(p) },
                  { label: "open tasks", value: p.open_tasks },
                ]}
                actions={actions(p.id, p.name, p.is_archived)}
              />
            );
          })}
        </CardGrid>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Program</Th>
              <Th>Status</Th>
              <Th>Work areas</Th>
              <Th>Plan</Th>
              <Th className="text-right">Linked units</Th>
              <Th className="text-right">Volunteers</Th>
              <Th className="text-right">Work areas staffed</Th>
              <Th className="text-right">Open tasks</Th>
              <Th>Duration</Th>
              <Th>Dates</Th>
              {admin && <Th className="text-right">Actions</Th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => {
              const pl = plans.get(p.id);
              return (
                <RowLink key={p.id} href={`/programs/${p.id}`}>
                  <Td>
                    <Link href={`/programs/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.name}</Link>
                    {p.is_archived && <span className="ml-2"><Badge>Archived</Badge></span>}
                  </Td>
                  <Td><StatusBadge status={p.status} /></Td>
                  <Td className="max-w-[18rem]"><WorkAreaBadges areas={areas.get(p.id) ?? []} max={3} empty={<span className="text-xs text-slate-400">—</span>} /></Td>
                  <Td className="min-w-[9rem]">
                    {pl && pl.activities > 0 ? (
                      <>
                        <ProgressBar value={pl.pct} tone={pl.overdue ? "warn" : pl.pct === 100 ? "good" : "brand"} />
                        {pl.overdue > 0 && <div className="text-xs font-medium text-rose-600">{pl.overdue} overdue</div>}
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">No activities</span>
                    )}
                  </Td>
                  <Td className="text-right tabular-nums">{p.units}</Td>
                  <Td className="text-right tabular-nums">{p.volunteers}</Td>
                  <Td className={p.total_areas && p.staffed_areas < p.total_areas ? "text-right tabular-nums text-amber-700" : "text-right tabular-nums"}>{staffedText(p)}</Td>
                  <Td className="text-right tabular-nums">{p.open_tasks}</Td>
                  <Td><DurationBadge months={p.duration_months} /></Td>
                  <Td className="whitespace-nowrap text-xs">{formatPeriod(p.start_date, p.end_date)}</Td>
                  {admin && <Td className="text-right">{actions(p.id, p.name, p.is_archived)}</Td>}
                </RowLink>
              );
            })}
          </tbody>
        </Table>
      )}
    </>
  );
}
