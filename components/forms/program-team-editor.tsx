"use client";
import { useMemo, useState } from "react";
import { Crown, Users, X } from "lucide-react";
import clsx from "clsx";
import { MultiSelectCombobox } from "@/components/client/multi-select-combobox";

/** An active volunteer the user may assign (only their own Affiliation / Chapter for leads). */
export interface AssignmentOption {
  id: string;
  name: string;
  code: string;
  unit: string;
  support_area: string | null;
  roles: string | null;
}

/** One volunteer in one work area. */
export interface AssignmentValue {
  work_area_id: string;
  volunteer_id: string;
  is_area_lead: boolean;
  notes: string;
}

/** Shown but not changeable by this user (volunteer outside their Affiliation / Chapter). */
export interface ReadOnlyAssignment {
  work_area_id: string;
  volunteer_id: string;
  name: string;
  unit: string;
  is_area_lead: boolean;
}

export type AssignmentLabels = Record<string, { name: string; detail: string; support_area: string | null }>;

export interface TeamEditorData {
  options: AssignmentOption[];
  initial: AssignmentValue[];
  readOnly: ReadOnlyAssignment[];
  /** assignments of volunteers outside the user's scope, per work area (counted only) */
  hiddenByArea: Record<string, number>;
  labels: AssignmentLabels;
}

/** Number of volunteers (editable, read-only and hidden) in each work area. */
export function peopleInArea(areaId: string, value: AssignmentValue[], readOnly: ReadOnlyAssignment[], hiddenByArea: Record<string, number>): number {
  return value.filter((v) => v.work_area_id === areaId).length + readOnly.filter((r) => r.work_area_id === areaId).length + (hiddenByArea[areaId] ?? 0);
}

/**
 * "Team & work areas": one block per selected work area, each with a searchable multi-select of volunteers, an
 * "area lead" choice (one per area) and optional notes. The same volunteer may be in several blocks.
 */
export function ProgramTeamEditor({
  areas,
  options,
  value,
  onChange,
  readOnly = [],
  hiddenByArea = {},
  labels = {},
  error,
}: {
  /** the program's selected work areas, in display order */
  areas: { id: string; name: string; is_active: boolean }[];
  options: AssignmentOption[];
  value: AssignmentValue[];
  onChange: (next: AssignmentValue[]) => void;
  readOnly?: ReadOnlyAssignment[];
  hiddenByArea?: Record<string, number>;
  labels?: AssignmentLabels;
  error?: string;
}) {
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const labelOf = (id: string) => {
    const o = byId.get(id);
    if (o) return { name: o.name, detail: `${o.code} · ${o.unit}`, support_area: o.support_area };
    return labels[id] ?? { name: "(not available)", detail: "", support_area: null };
  };
  const areaIds = new Set(areas.map((a) => a.id));
  const shown = value.filter((v) => areaIds.has(v.work_area_id));
  const distinct = new Set([...shown.map((v) => v.volunteer_id), ...readOnly.filter((r) => areaIds.has(r.work_area_id)).map((r) => r.volunteer_id)]).size;
  const hiddenTotal = areas.reduce((n, a) => n + (hiddenByArea[a.id] ?? 0), 0);
  const staffed = areas.filter((a) => peopleInArea(a.id, value, readOnly, hiddenByArea) > 0).length;

  function setArea(areaId: string, next: AssignmentValue[]) {
    onChange([...value.filter((v) => v.work_area_id !== areaId), ...next]);
  }

  if (areas.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 text-sm text-slate-500">
        Select work areas above to assign volunteers to them.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {areas.map((a) => (
        <AreaBlock
          key={a.id}
          area={a}
          options={options}
          value={value.filter((v) => v.work_area_id === a.id)}
          onChange={(next) => setArea(a.id, next)}
          readOnly={readOnly.filter((r) => r.work_area_id === a.id)}
          hidden={hiddenByArea[a.id] ?? 0}
          labelOf={labelOf}
        />
      ))}
      <p className="flex items-center gap-1.5 text-sm text-slate-600" aria-live="polite">
        <Users className="h-4 w-4 text-slate-400" aria-hidden />
        <span>
          <b className="font-semibold text-slate-800">{distinct}</b> volunteer{distinct === 1 ? "" : "s"} across{" "}
          <b className="font-semibold text-slate-800">{staffed}</b> work area{staffed === 1 ? "" : "s"}
          {areas.length > staffed && <span className="text-amber-700"> · {areas.length - staffed} unassigned</span>}
          {hiddenTotal > 0 && <span className="text-slate-400"> · plus {hiddenTotal} assignment{hiddenTotal === 1 ? "" : "s"} outside your affiliation or chapter</span>}
        </span>
      </p>
      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}

function AreaBlock({
  area,
  options,
  value,
  onChange,
  readOnly,
  hidden,
  labelOf,
}: {
  area: { id: string; name: string; is_active: boolean };
  options: AssignmentOption[];
  value: AssignmentValue[];
  onChange: (next: AssignmentValue[]) => void;
  readOnly: ReadOnlyAssignment[];
  hidden: number;
  labelOf: (id: string) => { name: string; detail: string; support_area: string | null };
}) {
  const [q, setQ] = useState("");
  const selected = new Set(value.map((v) => v.volunteer_id));
  const total = value.length + readOnly.length + hidden;
  // the lead may be someone this user cannot change: then nobody else can be marked as lead here
  const fixedLead = readOnly.find((r) => r.is_area_lead) ?? null;

  const search = useMemo(() => new Map(options.map((o) => [o.id, `${o.name} ${o.code} ${o.unit} ${o.support_area ?? ""} ${o.roles ?? ""}`.toLowerCase()])), [options]);
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter((o) => terms.every((t) => search.get(o.id)!.includes(t)));

  const toggle = (id: string) =>
    onChange(selected.has(id) ? value.filter((v) => v.volunteer_id !== id) : [...value, { work_area_id: area.id, volunteer_id: id, is_area_lead: false, notes: "" }]);
  const setLead = (id: string, on: boolean) => onChange(value.map((v) => ({ ...v, is_area_lead: v.volunteer_id === id ? on : on ? false : v.is_area_lead })));
  const setNotes = (id: string, notes: string) => onChange(value.map((v) => (v.volunteer_id === id ? { ...v, notes } : v)));

  return (
    <section
      className={clsx("rounded-xl border bg-white p-4", total === 0 ? "border-amber-200 bg-amber-50/40" : "border-slate-200")}
      aria-label={`${area.name} team`}
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800">
          {area.name}
          {!area.is_active && <span className="ml-1 text-xs font-normal text-slate-400">(deactivated)</span>}
        </h3>
        <span className={clsx("text-xs", total === 0 ? "font-medium text-amber-700" : "text-slate-500")}>
          {total === 0 ? "Unassigned" : `${total} volunteer${total === 1 ? "" : "s"}`}
        </span>
      </div>

      {(value.length > 0 || readOnly.length > 0) && (
        <ul className="mb-2 divide-y divide-slate-100 rounded-lg border border-slate-100">
          {value.map((v) => {
            const l = labelOf(v.volunteer_id);
            return (
              <li key={v.volunteer_id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-slate-800">{l.name}</span>
                  {v.is_area_lead && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200"><Crown className="h-3 w-3" aria-hidden /> Area lead</span>}
                  <span className="block truncate text-xs text-slate-500">
                    {l.detail}
                    {l.support_area ? ` · ${l.support_area}` : ""}
                  </span>
                </div>
                <label className={clsx("flex shrink-0 items-center gap-1.5 text-xs", fixedLead ? "text-slate-400" : "text-slate-600")} title={fixedLead ? `${fixedLead.name} is the area lead` : undefined}>
                  <input type="checkbox" checked={v.is_area_lead} disabled={!!fixedLead} onChange={(e) => setLead(v.volunteer_id, e.target.checked)} />
                  Area lead
                </label>
                <input
                  type="text"
                  value={v.notes}
                  maxLength={300}
                  onChange={(e) => setNotes(v.volunteer_id, e.target.value)}
                  placeholder="Notes (optional)"
                  aria-label={`Notes for ${l.name} in ${area.name}`}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:w-48"
                />
                <button type="button" onClick={() => toggle(v.volunteer_id)} aria-label={`Remove ${l.name} from ${area.name}`} className="tap self-end rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:self-auto">
                  <X className="h-4 w-4" />
                </button>
              </li>
            );
          })}
          {readOnly.map((r) => (
            <li key={`ro-${r.volunteer_id}`} className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500" title="Managed by another affiliation or chapter">
              <span className="min-w-0 flex-1">
                {r.name} <span className="text-xs">· {r.unit}</span>
              </span>
              {r.is_area_lead && <span className="text-xs font-medium text-amber-700">Area lead</span>}
            </li>
          ))}
        </ul>
      )}

      <MultiSelectCombobox
        items={matches}
        totalCount={options.length}
        query={q}
        onQueryChange={setQ}
        getKey={(o) => o.id}
        isSelected={(o) => selected.has(o.id)}
        onToggle={(o) => toggle(o.id)}
        placeholder={`Add volunteers to ${area.name}…`}
        ariaLabel={`Search volunteers to add to ${area.name}`}
        emptyText="There is no one you can assign. Only active volunteers in your own affiliation or chapter are listed."
        renderItem={(o) => (
          <>
            <span className="font-medium">{o.name}</span>
            {o.roles && <span className="ml-1.5 text-xs text-accent-600">{o.roles}</span>}
            <span className="block truncate text-xs text-slate-500">
              {o.unit}
              {o.support_area ? ` · ${o.support_area}` : ""}
            </span>
          </>
        )}
      />
      {hidden > 0 && <p className="mt-1.5 text-xs text-slate-500">{hidden} more volunteer{hidden === 1 ? " is" : "s are"} assigned here from outside your affiliation or chapter (kept as they are).</p>}
    </section>
  );
}
