"use client";
import { useMemo, useState } from "react";
import { X } from "lucide-react";
import clsx from "clsx";
import { MultiSelectCombobox } from "@/components/client/multi-select-combobox";

export interface RoleTagOption {
  id: string;
  /** main text, e.g. "Annual Gala – 12 Mar 2026 – Houston" or a volunteer's name */
  title: string;
  /** second line, e.g. "VOL-0012 · Canada / Toronto" */
  detail?: string;
  /** shown greyed, e.g. an inactive volunteer */
  muted?: boolean;
  /** extra words the search also matches (not shown), e.g. the ISO date "2026-03-12" or the affiliation */
  search?: string;
}

export interface RoleTagValue {
  id: string;
  role: string;
}

/**
 * Searchable multi-select: type to filter, click (or Enter) to select. The selection is shown as removable chips,
 * each with an optional free-text role (e.g. "Ticket desk"); chips stay visible whatever the search. The options only
 * contain what the user may choose (filtered on the server). The dropdown is a MultiSelectCombobox: never clipped by
 * the form cards, opens upward near the bottom of the screen, and loads every option page by page.
 */
export function RoleTagSelect({
  label,
  options,
  value,
  onChange,
  placeholder,
  rolePlaceholder = "Role (optional)",
  noOptionsText,
  initialLabels = {},
  hint,
  error,
  footer,
}: {
  label: string;
  options: RoleTagOption[];
  value: RoleTagValue[];
  onChange: (next: RoleTagValue[]) => void;
  placeholder: string;
  rolePlaceholder?: string;
  /** shown in the dropdown when there are no options at all */
  noOptionsText: string;
  /** labels for selected items that are not in `options` */
  initialLabels?: Record<string, string>;
  hint?: string;
  error?: string;
  /** extra note under the field (e.g. tags outside the user's scope) */
  footer?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const search = useMemo(() => new Map(options.map((o) => [o.id, `${o.title} ${o.detail ?? ""} ${o.search ?? ""}`.toLowerCase()])), [options]);
  const selected = new Set(value.map((v) => v.id));

  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter((o) => terms.every((t) => search.get(o.id)!.includes(t)));
  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((v) => v.id !== id) : [...value, { id, role: "" }]);
  const setRole = (id: string, role: string) => onChange(value.map((v) => (v.id === id ? { ...v, role } : v)));
  const titleOf = (id: string) => byId.get(id)?.title ?? initialLabels[id] ?? "(not available)";

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-slate-700">
          {label} <span className="font-normal text-slate-400">({value.length})</span>
        </span>
        {value.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="tap rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100">
            Clear all
          </button>
        )}
      </div>

      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label={`Selected – ${label}`}>
          {value.map((v) => {
            const title = titleOf(v.id);
            return (
              <li key={v.id} className="flex max-w-full flex-wrap items-center gap-1.5 rounded-2xl bg-brand-50 py-1 pl-3 pr-1 text-sm text-brand-800 ring-1 ring-inset ring-brand-200">
                <span className="min-w-0 truncate font-medium" title={title}>{title}</span>
                <input
                  type="text"
                  value={v.role}
                  maxLength={80}
                  onChange={(e) => setRole(v.id, e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                  placeholder={rolePlaceholder}
                  aria-label={`${rolePlaceholder} – ${title}`}
                  className="w-40 rounded-lg border border-brand-200 bg-white px-2 py-0.5 text-xs text-slate-700 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <button type="button" onClick={() => toggle(v.id)} aria-label={`Remove ${title}`} className="tap rounded-full p-1 opacity-70 hover:bg-white/70 hover:opacity-100">
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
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
        placeholder={placeholder}
        ariaLabel={label}
        emptyText={noOptionsText}
        invalid={!!error}
        renderItem={(o, on) => (
          <>
            <span className={clsx("block font-medium", o.muted && !on && "text-slate-400")}>{o.title}</span>
            {o.detail && <span className="block truncate text-xs text-slate-500">{o.detail}</span>}
          </>
        )}
      />
      {hint && !error && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
      {footer}
    </div>
  );
}
