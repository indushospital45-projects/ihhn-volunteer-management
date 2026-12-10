"use client";
import { useId } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { Field, Input } from "@/components/client/form";
import { InfoTip } from "@/components/client/info-tip";

/** An option of "Which area would you like to support?" (Settings → Support areas). */
export interface SupportAreaOption {
  id: string;
  name: string;
  is_active: boolean;
  is_other: boolean;
}

/**
 * "Which area would you like to support?": one or more check boxes, in the same card style as the Volunteer
 * Categories picker (native checkboxes in a fieldset: Tab moves between them, Space toggles; the whole row is the
 * label, so it is clickable). Ticking "Other" shows a required description field.
 */
export function SupportAreaPicker({
  options,
  value,
  onChange,
  other,
  onOtherChange,
  error,
  otherError,
  required,
  label,
}: {
  options: SupportAreaOption[];
  value: string[];
  onChange: (next: string[]) => void;
  /** description for "Other" */
  other: string;
  onOtherChange: (text: string) => void;
  error?: string;
  otherError?: string;
  required?: boolean;
  label: string;
}) {
  const uid = useId();
  const helpId = `${uid}-help`;
  const errorId = `${uid}-error`;
  const selected = new Set(value);
  const otherOption = options.find((o) => o.is_other) ?? null;
  const otherTicked = !!otherOption && selected.has(otherOption.id);
  const toggle = (id: string, on: boolean) => {
    // keep the Settings order, whatever order they were clicked in
    const next = new Set(value);
    if (on) next.add(id);
    else next.delete(id);
    onChange(options.filter((o) => next.has(o.id)).map((o) => o.id));
  };

  return (
    <fieldset aria-describedby={error ? `${helpId} ${errorId}` : helpId} aria-invalid={error ? true : undefined} aria-required={required || undefined}>
      <legend className="mb-1 text-[13px] font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-red-600" aria-hidden>*</span>}
        {required && <span className="sr-only"> (required, choose one or more)</span>}
        <InfoTip text="The kinds of work the volunteer would like to help with. Tick one or more. Administrators manage this list in Settings → Support areas." align="left" />
      </legend>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p id={helpId} className="text-sm text-slate-600">Tick every area you would like to help with.</p>
        <div className="flex items-center gap-3 text-sm">
          <span aria-live="polite" className={clsx("rounded-full px-2.5 py-0.5 font-medium tabular-nums", value.length ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-600")}>
            {value.length} selected
          </span>
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={!value.length}
            className="rounded font-medium text-brand-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
          >
            Clear
          </button>
        </div>
      </div>

      {options.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          No support areas are available. An administrator can add them in Settings → Support areas.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {options.map((o) => {
            const on = selected.has(o.id);
            return (
              <label
                key={o.id}
                className={clsx(
                  "group relative flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition",
                  "hover:-translate-y-px hover:shadow-md focus-within:ring-4 focus-within:ring-brand-500/20",
                  on ? "border-brand-500 bg-brand-50/60 shadow-sm ring-1 ring-brand-500" : "border-slate-200 bg-white hover:border-slate-300",
                )}
              >
                <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                  <input
                    type="checkbox"
                    name="support_area_ids"
                    value={o.id}
                    checked={on}
                    onChange={(e) => toggle(o.id, e.target.checked)}
                    className="peer h-5 w-5 cursor-pointer appearance-none rounded-md border-2 border-slate-300 bg-white transition checked:border-brand-600 checked:bg-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                  />
                  <Check className="pointer-events-none absolute h-3.5 w-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold leading-snug text-slate-900">
                  {o.name}
                  {!o.is_active && <span className="ml-1 text-xs font-normal text-slate-500">(no longer offered)</span>}
                </span>
              </label>
            );
          })}
        </div>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
      {otherTicked && (
        <Field label="Please describe the other area you would like to support" required error={otherError} className="mt-4">
          <Input autoFocus maxLength={200} value={other} onChange={(e) => onOtherChange(e.target.value)} invalid={!!otherError} />
        </Field>
      )}
    </fieldset>
  );
}
