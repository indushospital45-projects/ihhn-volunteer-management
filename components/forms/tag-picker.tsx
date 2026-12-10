"use client";
import { useMemo, useState } from "react";
import { Building2, Crown, User, Users, X } from "lucide-react";
import clsx from "clsx";
import { MultiSelectCombobox } from "@/components/client/multi-select-combobox";

export type TagKind = "volunteer" | "chapter" | "sub_chapter";

export interface TagValue {
  kind: TagKind;
  id: string;
  work_area_ids: string[];
}

export interface TagPickerOptions {
  chapters: { id: string; name: string }[];
  subChapters: { id: string; name: string; chapter_id: string; chapter_name: string }[];
  people: { id: string; name: string; code: string; unit: string; chapter_id: string; sub_chapter_id: string | null; roles: string | null }[];
}

/** A tag that is shown but cannot be changed by this user (outside their units, or inactive). */
export interface ReadOnlyTag {
  kind: TagKind;
  id: string;
  name: string;
  unit: string;
  roles: string | null;
  active: boolean;
  work_areas: { id: string; name: string }[];
}

interface Option {
  kind: TagKind;
  id: string;
  name: string;
  detail: string;
  role: string | null;
  search: string;
}

const GROUPS: { key: "chapter" | "sub_chapter" | "management" | "volunteer"; label: string; icon: typeof User }[] = [
  { key: "chapter", label: "Affiliations (whole affiliation team)", icon: Building2 },
  { key: "sub_chapter", label: "Chapters (whole team)", icon: Users },
  { key: "management", label: "Management", icon: Crown },
  { key: "volunteer", label: "Volunteers", icon: User },
];

/**
 * Searchable multi-select for tagging volunteers, management leads and whole chapters / sub-chapters,
 * with the work area(s) each one handles. Options only contain what the user is allowed to tag.
 */
export function TagPicker({
  options,
  workAreas,
  value,
  onChange,
  readOnly = [],
  error,
  label = "Tagged people & teams",
  hint,
  initialLabels = {},
}: {
  options: TagPickerOptions;
  /** the program's work areas */
  workAreas: { id: string; name: string; is_active: boolean }[];
  value: TagValue[];
  onChange: (next: TagValue[]) => void;
  readOnly?: ReadOnlyTag[];
  error?: string;
  label?: string;
  hint?: string;
  /** labels for selected tags that are no longer in `options` (e.g. a volunteer who became inactive) */
  initialLabels?: Record<string, { name: string; detail: string; role: string | null }>;
}) {
  const [q, setQ] = useState("");

  const all = useMemo<Option[]>(() => {
    const out: Option[] = [];
    for (const c of options.chapters) out.push({ kind: "chapter", id: c.id, name: c.name, detail: "Whole affiliation team", role: null, search: c.name.toLowerCase() });
    for (const s of options.subChapters) out.push({ kind: "sub_chapter", id: s.id, name: s.name, detail: `${s.chapter_name} · whole team`, role: null, search: `${s.name} ${s.chapter_name}`.toLowerCase() });
    for (const p of options.people) {
      out.push({ kind: "volunteer", id: p.id, name: p.name, detail: `${p.code} · ${p.unit}`, role: p.roles, search: `${p.name} ${p.code} ${p.unit} ${p.roles ?? ""}`.toLowerCase() });
    }
    return out;
  }, [options]);
  const byKey = useMemo(() => new Map(all.map((o) => [`${o.kind}:${o.id}`, o])), [all]);
  const selected = new Set(value.map((v) => `${v.kind}:${v.id}`));
  const activeAreas = workAreas.filter((w) => w.is_active);

  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = all.filter((o) => terms.every((t) => o.search.includes(t)));
  const groupKey = (o: Option): (typeof GROUPS)[number]["key"] => (o.kind === "volunteer" ? (o.role ? "management" : "volunteer") : o.kind);
  const grouped = GROUPS.map((g) => ({ ...g, items: matches.filter((o) => groupKey(o) === g.key) })).filter((g) => g.items.length > 0);
  // in group order, so each group heading appears once
  const ordered = grouped.flatMap((g) => g.items);

  function toggle(o: Option) {
    const key = `${o.kind}:${o.id}`;
    if (selected.has(key)) onChange(value.filter((v) => `${v.kind}:${v.id}` !== key));
    else onChange([...value, { kind: o.kind, id: o.id, work_area_ids: [] }]);
  }
  function setAreas(i: number, ids: string[]) {
    onChange(value.map((v, j) => (j === i ? { ...v, work_area_ids: ids } : v)));
  }
  const labelOf = (v: TagValue) => {
    const o = byKey.get(`${v.kind}:${v.id}`);
    if (o) return o;
    const l = initialLabels[`${v.kind}:${v.id}`];
    return { kind: v.kind, id: v.id, name: l?.name ?? "(not available)", detail: l?.detail ?? "", role: l?.role ?? null, search: "" };
  };

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">
          {label} <span className="font-normal text-slate-400">({value.length + readOnly.length})</span>
        </span>
        {value.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="tap rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100">
            Clear all
          </button>
        )}
      </div>

      {/* search + dropdown */}
      <MultiSelectCombobox
        items={ordered}
        totalCount={all.length}
        query={q}
        onQueryChange={setQ}
        getKey={(o) => `${o.kind}:${o.id}`}
        isSelected={(o) => selected.has(`${o.kind}:${o.id}`)}
        onToggle={toggle}
        groupOf={(o) => {
          const g = grouped.find((x) => x.key === groupKey(o))!;
          return {
            key: g.key,
            label: (
              <>
                <g.icon className="h-3.5 w-3.5" /> {g.label} <span className="font-normal normal-case">({g.items.length})</span>
              </>
            ),
          };
        }}
        placeholder="Search volunteers, leads, affiliations or chapters…"
        ariaLabel="Search people and teams to tag"
        emptyText="There is no one you can tag. Only active volunteers and teams in your own affiliation or chapter can be tagged."
        invalid={!!error}
        renderItem={(o) => (
          <>
            <span className="font-medium">{o.name}</span>
            {o.role && <span className="ml-1.5 text-xs text-accent-600">{o.role}</span>}
            <span className="block truncate text-xs text-slate-500">{o.detail}</span>
          </>
        )}
      />
      {hint && !error && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}

      {/* selected */}
      {(value.length > 0 || readOnly.length > 0) && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200/80">
          {value.map((v, i) => {
            const o = labelOf(v);
            const Icon = v.kind === "chapter" ? Building2 : v.kind === "sub_chapter" ? Users : o.role ? Crown : User;
            // program's active areas, plus deactivated ones this person already has
            const areaChoices = workAreas.filter((w) => w.is_active || v.work_area_ids.includes(w.id));
            return (
              <li key={`${v.kind}:${v.id}`} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <Icon className={clsx("mt-0.5 h-4 w-4 shrink-0", o.role ? "text-accent-600" : "text-slate-400")} aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">
                      {o.name}
                      {o.role && <span className="ml-1.5 text-xs font-normal text-accent-600">{o.role}</span>}
                    </p>
                    <p className="truncate text-xs text-slate-500">{o.detail}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1 sm:max-w-[60%] sm:justify-end">
                  {areaChoices.length === 0 ? (
                    <span className="text-xs text-slate-400">{activeAreas.length === 0 ? "Program has no work areas" : ""}</span>
                  ) : (
                    areaChoices.map((w) => {
                      const on = v.work_area_ids.includes(w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          aria-pressed={on}
                          title={on ? `Handles ${w.name}` : `Give ${o.name} ${w.name}`}
                          onClick={() => setAreas(i, on ? v.work_area_ids.filter((x) => x !== w.id) : [...v.work_area_ids, w.id])}
                          className={clsx(
                            "tap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset",
                            on ? "bg-teal-600 text-white ring-teal-600" : "bg-white text-slate-500 ring-slate-200 hover:bg-teal-50 hover:text-teal-700",
                          )}
                        >
                          {w.name}
                        </button>
                      );
                    })
                  )}
                  <button
                    type="button"
                    onClick={() => onChange(value.filter((_, j) => j !== i))}
                    className="tap ml-1 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Remove ${o.name}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
          {readOnly.map((t) => (
            <li key={`ro-${t.kind}:${t.id}`} className="flex flex-col gap-1 bg-slate-50/60 px-3 py-2.5 text-slate-500 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  {t.name}
                  {t.roles && <span className="ml-1.5 text-xs text-accent-600">{t.roles}</span>}
                  {!t.active && <span className="ml-1.5 text-xs">(inactive)</span>}
                </p>
                <p className="truncate text-xs">{t.unit}</p>
              </div>
              <span className="text-xs">{t.work_areas.map((w) => w.name).join(", ") || "—"} · managed by another unit</span>
            </li>
          ))}
        </ul>
      )}
      {value.length > 0 && activeAreas.length > 0 && (
        <p className="mt-1.5 text-xs text-slate-500">Click a work area next to a name to set what that person or team handles (optional, several allowed).</p>
      )}
    </div>
  );
}
