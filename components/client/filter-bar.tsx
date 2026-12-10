"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Search, X } from "lucide-react";
import clsx from "clsx";

export interface FilterOption {
  value: string;
  label: string;
  /** value of the parent filter this option belongs to (e.g. chapter of a sub-chapter) */
  parent?: string;
}

export interface FilterField {
  name: string;
  label: string;
  /**
   * "combobox": a select with a search box, for long option lists.
   * "multiselect": several options at once, stored comma-separated in the URL (?category=a,b).
   */
  type: "select" | "text" | "date" | "combobox" | "multiselect";
  options?: FilterOption[];
  /** name of another filter; options are narrowed to those whose parent matches it */
  dependsOn?: string;
  /** filters to clear when this one changes */
  resets?: string[];
  placeholder?: string;
  /** label of the empty option (defaults to "All …") */
  emptyLabel?: string;
}

function Inner({ fields }: { fields: FilterField[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const textFields = fields.filter((f) => f.type === "text");
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(textFields.map((f) => [f.name, params.get(f.name) ?? ""])));

  useEffect(() => {
    setTexts(Object.fromEntries(textFields.map((f) => [f.name, params.get(f.name) ?? ""])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  function apply(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function onSelect(field: FilterField, value: string) {
    const changes: Record<string, string | null> = { [field.name]: value || null };
    for (const r of field.resets ?? []) changes[r] = null;
    apply(changes);
  }

  const active = fields.some((f) => params.get(f.name));

  return (
    <form
      className="mb-5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        apply(Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v.trim() || null])));
      }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
        {fields.map((f) => {
          if (f.type === "text") {
            return (
              <label key={f.name} className="relative block">
                <span className="sr-only">{f.label}</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={texts[f.name] ?? ""}
                  placeholder={f.placeholder ?? f.label}
                  onChange={(e) => setTexts((t) => ({ ...t, [f.name]: e.target.value }))}
                  onBlur={() => {
                    const v = (texts[f.name] ?? "").trim();
                    if (v !== (params.get(f.name) ?? "")) apply({ [f.name]: v || null });
                  }}
                  className="block w-full py-2 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm shadow-sm shadow-slate-900/[0.02] transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
                />
              </label>
            );
          }
          if (f.type === "date") {
            return (
              <label key={f.name} className="flex items-center gap-2 text-sm text-slate-600">
                <span className="w-16 shrink-0">{f.label}</span>
                <input
                  type="date"
                  value={params.get(f.name) ?? ""}
                  onChange={(e) => apply({ [f.name]: e.target.value || null })}
                  className="block w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm shadow-slate-900/[0.02] transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
                />
              </label>
            );
          }
          const parentValue = f.dependsOn ? params.get(f.dependsOn) : null;
          const options = (f.options ?? []).filter((o) => !parentValue || !o.parent || o.parent === parentValue);
          if (f.type === "multiselect") {
            const raw = params.get(f.name) ?? "";
            const chosen = raw ? raw.split(",").filter(Boolean) : [];
            return <MultiFilter key={f.name} field={f} options={options} value={chosen} onChange={(v) => onSelect(f, v.join(","))} />;
          }
          if (f.type === "combobox") {
            return <ComboFilter key={f.name} field={f} options={options} value={params.get(f.name) ?? ""} onChange={(v) => onSelect(f, v)} />;
          }
          return (
            <label key={f.name} className="block">
              <span className="sr-only">{f.label}</span>
              <select
                value={params.get(f.name) ?? ""}
                onChange={(e) => onSelect(f, e.target.value)}
                className="block w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm shadow-sm shadow-slate-900/[0.02] transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
              >
                <option value="">{f.emptyLabel ?? `All ${f.label.toLowerCase()}`}</option>
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-end gap-2">
        {active && (
          <button
            type="button"
            onClick={() => {
              setTexts({});
              apply(Object.fromEntries(fields.map((f) => [f.name, null])));
            }}
            className="btn btn-ghost rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" /> Clear all filters
          </button>
        )}
        {textFields.length > 0 && (
          <button type="submit" className="btn rounded-lg bg-brand-600 px-3.5 py-1.5 text-sm text-white shadow-brand-600/25 hover:bg-brand-700">
            Search
          </button>
        )}
      </div>
    </form>
  );
}

const COMBO_MAX = 80;

/** Searchable single-choice filter: a button showing the current choice that opens a search box and a list. */
function ComboFilter({ field, options, value, onChange }: { field: FilterField; options: FilterOption[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const empty = field.emptyLabel ?? `All ${field.label.toLowerCase()}`;
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter((o) => terms.every((t) => o.label.toLowerCase().includes(t)));
  const choose = (v: string) => {
    setOpen(false);
    setQ("");
    if (v !== value) onChange(v);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={field.label}
        title={current?.label}
        className={clsx(
          "flex w-full items-center gap-2 rounded-xl border bg-white px-3 py-2 text-left text-sm shadow-sm shadow-slate-900/[0.02] transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15",
          current ? "border-brand-300 text-slate-800" : "border-slate-200 text-slate-700",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{current ? current.label : value ? `${field.label}: (not available)` : empty}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1.5 w-[min(28rem,90vw)] rounded-xl border border-slate-200/80 bg-white p-1 shadow-xl shadow-slate-900/10">
          <div className="relative p-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              autoFocus
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (matches[0]) choose(matches[0].value);
                }
              }}
              placeholder={field.placeholder ?? `Search ${field.label.toLowerCase()}…`}
              aria-label={`Search ${field.label.toLowerCase()}`}
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <ul role="listbox" className="max-h-72 overflow-y-auto">
            <li>
              <button type="button" role="option" aria-selected={!value} onClick={() => choose("")} className={clsx("tap w-full rounded-lg px-3 py-1.5 text-left text-sm", !value ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-50")}>
                {empty}
              </button>
            </li>
            {matches.slice(0, COMBO_MAX).map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  onClick={() => choose(o.value)}
                  className={clsx("tap w-full rounded-lg px-3 py-1.5 text-left text-sm", o.value === value ? "bg-brand-50 font-medium text-brand-800" : "hover:bg-slate-50")}
                >
                  {o.label}
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{options.length ? `No matches for “${q}”.` : "Nothing to choose from."}</li>}
            {matches.length > COMBO_MAX && <li className="px-3 py-1 text-xs text-slate-400">{matches.length - COMBO_MAX} more – type to narrow the list.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Multi-choice filter: a button ("All categories", "Events", "3 categories") that opens a list of checkboxes.
 * Records matching ANY chosen option are shown. Escape or a click outside closes the list.
 */
function MultiFilter({ field, options, value, onChange }: { field: FilterField; options: FilterOption[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = `${field.name}-multi-list`;
  const empty = field.emptyLabel ?? `All ${field.label.toLowerCase()}`;
  const chosen = options.filter((o) => value.includes(o.value));
  const unknown = value.length - chosen.length;
  const summary =
    value.length === 0 ? empty : chosen.length === 1 && !unknown ? chosen[0].label : `${value.length} ${field.label.toLowerCase()}`;

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const toggle = (v: string, on: boolean) => {
    const next = new Set(value);
    if (on) next.add(v);
    else next.delete(v);
    // keep the options' order in the URL
    onChange(options.map((o) => o.value).filter((x) => next.has(x)));
  };

  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${field.label}: ${summary}`}
        title={chosen.map((o) => o.label).join(", ") || undefined}
        className={clsx(
          "flex w-full items-center gap-2 rounded-xl border bg-white px-3 py-2 text-left text-sm shadow-sm shadow-slate-900/[0.02] transition hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15",
          value.length ? "border-brand-300 text-slate-800" : "border-slate-200 text-slate-700",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        {value.length > 1 && <span className="rounded-full bg-brand-50 px-1.5 text-xs font-semibold tabular-nums text-brand-700">{value.length}</span>}
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      </button>
      {open && (
        <div id={listId} className="absolute left-0 top-full z-30 mt-1.5 w-[min(24rem,90vw)] rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          <fieldset>
            <legend className="sr-only">{field.label} (shows records in any of the chosen options)</legend>
            <ul className="max-h-80 overflow-y-auto">
              {options.map((o) => (
                <li key={o.value}>
                  <label className="tap flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={value.includes(o.value)}
                      onChange={(e) => toggle(o.value, e.target.checked)}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600"
                    />
                    <span className={value.includes(o.value) ? "font-medium text-slate-900" : "text-slate-700"}>{o.label}</span>
                  </label>
                </li>
              ))}
              {options.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Nothing to choose from.</li>}
            </ul>
          </fieldset>
          <div className="mt-1 flex items-center justify-between border-t border-slate-100 px-2 pt-1.5 text-xs">
            <span className="text-slate-500">Matches any chosen option</span>
            <button type="button" onClick={() => onChange([])} disabled={!value.length} className="rounded font-medium text-brand-700 hover:underline disabled:text-slate-400 disabled:no-underline">
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function FilterBar({ fields }: { fields: FilterField[] }) {
  return (
    <Suspense fallback={<div className="mb-4 h-24 animate-pulse rounded-xl bg-slate-100" />}>
      <Inner fields={fields} />
    </Suspense>
  );
}
