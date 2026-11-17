"use client";
import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

export interface FilterOption {
  value: string;
  label: string;
  /** value of the parent filter this option belongs to (e.g. chapter of a sub-chapter) */
  parent?: string;
}

export interface FilterField {
  name: string;
  label: string;
  type: "select" | "text" | "date";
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

export function FilterBar({ fields }: { fields: FilterField[] }) {
  return (
    <Suspense fallback={<div className="mb-4 h-24 animate-pulse rounded-xl bg-slate-100" />}>
      <Inner fields={fields} />
    </Suspense>
  );
}
