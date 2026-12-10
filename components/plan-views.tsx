// Server-rendered views of program plans (one month per month of the program's duration).
import Link from "next/link";
import { AlertTriangle, Building2, CalendarDays, Crown, User, Users } from "lucide-react";
import type { ActivityRow, TagGroup } from "@/lib/data/program-plans";
import { monthEnd, monthLabel, planMonthStart } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Badge, cn, EmptyState, ProgressBar, StatusBadge, Table, Td, Th } from "./ui";
import { EditLink } from "./client/edit-link";
import { ActionButton } from "./client/action-button";

/** Small chips for tagged people / teams, with role and work areas. */
export function TagChips({ tags, hidden, max, compact }: { tags: TagGroup[]; hidden?: boolean; max?: number; compact?: boolean }) {
  if (!tags.length && !hidden) return <span className="text-xs text-slate-400">No one tagged yet</span>;
  const shown = max ? tags.slice(0, max) : tags;
  const rest = tags.length - shown.length;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {shown.map((t) => {
        const Icon = t.kind === "chapter" ? Building2 : t.kind === "sub_chapter" ? Users : t.roles ? Crown : User;
        const href = t.kind === "volunteer" ? `/volunteers/${t.id}` : t.kind === "chapter" ? `/chapters/${t.id}` : `/sub-chapters/${t.id}`;
        return (
          <li key={`${t.kind}:${t.id}`}>
            <Link
              href={href}
              title={`${t.name}${t.roles ? ` – ${t.roles}` : ""} · ${t.unit}${t.work_areas.length ? ` · ${t.work_areas.map((w) => w.name).join(", ")}` : ""}`}
              className={cn(
                "tap inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-xs hover:-translate-y-px hover:border-brand-300 hover:bg-brand-50",
                t.active ? "border-slate-200 bg-white text-slate-700" : "border-dashed border-slate-300 bg-slate-50 text-slate-400 line-through",
              )}
            >
              <Icon className={cn("h-3 w-3 shrink-0", t.roles ? "text-accent-600" : "text-slate-400")} aria-hidden />
              <span className="truncate">{t.kind === "volunteer" ? t.name : t.unit}</span>
              {!compact && t.roles && <span className="hidden truncate text-[11px] text-accent-600 sm:inline">· {t.roles.split(",")[0]}</span>}
              {!compact && t.work_areas.length > 0 && <span className="truncate text-[11px] text-teal-700">· {t.work_areas.map((w) => w.name).join(", ")}</span>}
            </Link>
          </li>
        );
      })}
      {rest > 0 && <li><Badge>+{rest}</Badge></li>}
      {hidden && <li className="text-[11px] italic text-slate-400">+ others outside your access</li>}
    </ul>
  );
}

export interface ActivityPermissions {
  /** can open the edit page (full edit, progress update, or tagging) */
  canOpen: (a: ActivityRow) => boolean;
  /** label for that link */
  openLabel: (a: ActivityRow) => string;
  /** can create tasks from the activity */
  canCreateTasks: (a: ActivityRow) => boolean;
}

function ActivityCard({ a, programId, perms }: { a: ActivityRow; programId: string; perms?: ActivityPermissions }) {
  const done = a.status === "completed";
  return (
    <li
      id={`activity-${a.id}`}
      className={cn(
        "scroll-mt-24 rounded-xl border bg-white p-3 transition hover:-translate-y-px hover:shadow-lift target:ring-2 target:ring-brand-400",
        a.is_overdue ? "border-rose-200 bg-rose-50/40" : done ? "border-emerald-200/70" : a.status === "skipped" ? "border-slate-200 opacity-70" : "border-slate-200/80",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cn("min-w-0 text-sm font-medium", a.status === "skipped" ? "text-slate-500 line-through" : "text-slate-900")}>{a.title}</p>
        {a.is_overdue ? <Badge tone="red">Overdue</Badge> : <StatusBadge status={a.status} />}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        {a.work_area_name && <Badge tone="teal">{a.work_area_name}</Badge>}
        <span className={cn("inline-flex items-center gap-1", a.is_overdue && "font-medium text-rose-600")}>
          <CalendarDays className="h-3 w-3" aria-hidden /> {a.due_date ? `Due ${formatDate(a.due_date)}` : `By ${formatDate(a.month_end)}`}
        </span>
        {a.target && <span>· Target: {a.target}</span>}
      </div>
      {a.status !== "skipped" && (
        <div className="mt-2">
          <ProgressBar value={done ? 100 : a.progress} tone={a.is_overdue ? "bad" : done ? "good" : "brand"} />
        </div>
      )}
      <div className="mt-2">
        <TagChips tags={a.tags} hidden={a.has_hidden_tags} />
      </div>
      {a.notes && <p className="mt-2 line-clamp-2 whitespace-pre-wrap text-xs text-slate-500">{a.notes}</p>}
      {perms && (perms.canOpen(a) || perms.canCreateTasks(a) || a.tasks_created > 0) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1 border-t border-slate-100 pt-2">
          {a.tasks_created > 0 && (
            <Link href={`/tasks?program=${programId}`} className="mr-auto text-[11px] text-brand-700 hover:underline">
              {a.tasks_created} task{a.tasks_created === 1 ? "" : "s"} created
            </Link>
          )}
          {perms.canCreateTasks(a) && (
            <ActionButton
              url={`/api/plan-activities/${a.id}/tasks`}
              method="POST"
              variant="ghost"
              size="sm"
              label="Create tasks"
              success="Tasks created for the tagged people"
              confirm={{
                title: "Create tasks from this activity?",
                message: "A normal task is created for each of your units on this activity, assigned to its tagged volunteers. Units that already have a task from this activity are skipped.",
                confirmLabel: "Create tasks",
              }}
            />
          )}
          {perms.canOpen(a) && <EditLink href={`/programs/${programId}/plan/activities/${a.id}/edit`} label={perms.openLabel(a)} />}
        </div>
      )}
    </li>
  );
}

/** Month-by-month grid of a plan. The current month is highlighted; overdue activities are red. */
export function PlanMonthGrid({
  programId,
  startMonth,
  months,
  activities,
  canAdd,
  perms,
  workAreaFilter,
}: {
  programId: string;
  startMonth: string;
  /** number of plan months: the program's duration (3, 6 or 12) */
  months: number;
  activities: ActivityRow[];
  canAdd: boolean;
  perms: ActivityPermissions;
  workAreaFilter?: string | null;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const shown = workAreaFilter ? activities.filter((a) => a.work_area_id === workAreaFilter) : activities;
  return (
    <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: months }, (_, i) => i + 1).map((n) => {
        const start = planMonthStart(startMonth, n);
        const end = monthEnd(start);
        const current = today >= start && today <= end;
        const past = today > end;
        const items = shown.filter((a) => a.month_no === n);
        const overdue = items.filter((a) => a.is_overdue).length;
        const counted = items.filter((a) => a.status !== "skipped");
        const pct = counted.length ? Math.round(counted.reduce((s, a) => s + (a.status === "completed" ? 100 : a.progress), 0) / counted.length) : null;
        return (
          <li
            key={n}
            className={cn(
              "flex flex-col rounded-2xl border p-4 shadow-card",
              current ? "border-brand-300 bg-brand-50/50 ring-2 ring-brand-200" : past ? "border-slate-200/80 bg-slate-50/50" : "border-slate-200/80 bg-white",
            )}
            aria-current={current ? "date" : undefined}
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Month {n}</p>
                <h3 className="font-display text-[15px] font-semibold text-slate-900">
                  {monthLabel(start)} {current && <span className="ml-1 align-middle"><Badge tone="blue">This month</Badge></span>}
                </h3>
              </div>
              <div className="text-right text-xs text-slate-500">
                {items.length > 0 && <p>{items.length} activit{items.length === 1 ? "y" : "ies"}</p>}
                {overdue > 0 && <p className="inline-flex items-center gap-1 font-medium text-rose-600"><AlertTriangle className="h-3 w-3" /> {overdue} overdue</p>}
              </div>
            </div>
            {pct !== null && <div className="mb-3"><ProgressBar value={pct} tone={overdue ? "bad" : pct === 100 ? "good" : "brand"} /></div>}
            {items.length === 0 ? (
              <p className="flex-1 rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">No activities{workAreaFilter ? " in this work area" : ""}</p>
            ) : (
              <ul className="flex-1 space-y-2">
                {items.map((a) => <ActivityCard key={a.id} a={a} programId={programId} perms={perms} />)}
              </ul>
            )}
            {canAdd && (
              <div className="mt-3">
                <EditLink href={`/programs/${programId}/plan/activities/new?month=${n}`} create variant="ghost" label="Add activity" />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Compact table of activities across programs (volunteer profiles, chapter pages). */
export function ActivityTable({
  rows,
  empty = "No program activities.",
  via,
}: {
  rows: ActivityRow[];
  empty?: string;
  /** explains how a row relates to the page (e.g. "Direct" / "Via Houston team") */
  via?: (a: ActivityRow) => string | null;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Activity</Th>
          <Th>Program · month</Th>
          <Th>Work area</Th>
          <Th>Due</Th>
          <Th>Status</Th>
          <Th className="min-w-[8rem]">Progress</Th>
          <Th>Tagged</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((a) => (
          <tr key={a.id} className={cn("hover:bg-slate-50/70", a.is_overdue && "bg-rose-50/40")}>
            <Td>
              <Link href={`/programs/${a.program_id}?tab=plan#activity-${a.id}`} className="font-medium text-brand-700 hover:underline">{a.title}</Link>
              {via && via(a) && <div className="text-xs text-slate-400">{via(a)}</div>}
            </Td>
            <Td className="text-xs">
              <Link href={`/programs/${a.program_id}?tab=plan`} className="hover:underline">{a.program_name}</Link>
              <div className="text-slate-400">Month {a.month_no} · {monthLabel(a.month_start)}</div>
            </Td>
            <Td>{a.work_area_name ? <Badge tone="teal">{a.work_area_name}</Badge> : <span className="text-xs text-slate-400">—</span>}</Td>
            <Td className={cn("whitespace-nowrap text-xs", a.is_overdue && "font-medium text-rose-600")}>{formatDate(a.effective_due)}</Td>
            <Td>{a.is_overdue ? <Badge tone="red">Overdue</Badge> : <StatusBadge status={a.status} />}</Td>
            <Td><ProgressBar value={a.status === "completed" ? 100 : a.progress} tone={a.is_overdue ? "bad" : a.status === "completed" ? "good" : "brand"} /></Td>
            <Td className="max-w-[16rem]"><TagChips tags={a.tags} hidden={a.has_hidden_tags} max={3} compact /></Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
