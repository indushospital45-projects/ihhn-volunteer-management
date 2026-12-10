"use client";
import { InfoTip } from "@/components/client/info-tip";
import { Check } from "lucide-react";
import clsx from "clsx";

export interface WorkAreaOption {
  id: string;
  name: string;
  is_active: boolean;
}

/**
 * Multi-select grid of work-area check boxes with "Select all / Clear".
 * Deactivated areas are only shown when already selected (they can be unticked, not newly ticked).
 */
export function WorkAreaCheckboxes({
  options,
  value,
  onChange,
  error,
  label = "Work areas",
  hint,
}: {
  options: WorkAreaOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  error?: string;
  label?: string;
  hint?: string;
}) {
  const visible = options.filter((o) => o.is_active || value.includes(o.id));
  const active = visible.filter((o) => o.is_active);
  const allOn = active.length > 0 && active.every((o) => value.includes(o.id));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium text-slate-700">
          {label} <span className="font-normal text-slate-400">({value.length} selected)</span>
          <InfoTip text="Work areas are the teams of a program, such as Tickets or Food. Tick the ones this program uses; then assign volunteers to each work area under Team & work areas." align="left" />
        </legend>
        <div className="flex gap-1 text-xs">
          <button
            type="button"
            className="tap rounded-lg px-2 py-1 font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-40"
            disabled={allOn || active.length === 0}
            onClick={() => onChange(Array.from(new Set([...value, ...active.map((o) => o.id)])))}
          >
            Select all
          </button>
          <button
            type="button"
            className="tap rounded-lg px-2 py-1 font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40"
            disabled={value.length === 0}
            onClick={() => onChange([])}
          >
            Clear
          </button>
        </div>
      </div>
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 text-sm text-slate-500">
          No work areas are configured. An administrator can add them in Settings → Work areas.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((o) => {
            const on = value.includes(o.id);
            return (
              <label
                key={o.id}
                className={clsx(
                  "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition hover:-translate-y-px hover:shadow-sm",
                  on ? "border-brand-300 bg-brand-50/70 text-brand-800" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                  !o.is_active && "opacity-75",
                )}
              >
                <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(o.id)} />
                <span
                  aria-hidden
                  className={clsx(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                    on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white",
                  )}
                >
                  {on && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">{o.name}</span>
                {!o.is_active && <span className="text-[11px] text-slate-400">deactivated</span>}
              </label>
            );
          })}
        </div>
      )}
      {hint && !error && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </fieldset>
  );
}
