"use client";
import clsx from "clsx";
import { InfoTip } from "./info-tip";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Field({
  label,
  error,
  hint,
  required,
  info,
  children,
  className,
}: {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  /** short explanation shown by an "i" tooltip next to the label */
  info?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-red-600" aria-hidden>*</span>}
        {info && <InfoTip text={info} />}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

const control =
  "block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm shadow-slate-900/[0.02] transition placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500";

export function Input({ className, invalid, ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...props} aria-invalid={invalid || undefined} className={clsx(control, invalid && "border-red-400", className)} />;
}

export function Textarea({ className, invalid, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea rows={3} {...props} aria-invalid={invalid || undefined} className={clsx(control, invalid && "border-red-400", className)} />;
}

export function Select({ className, invalid, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select {...props} aria-invalid={invalid || undefined} className={clsx(control, "pr-8", invalid && "border-red-400", className)}>
      {children}
    </select>
  );
}

/**
 * Accessible single-choice group: native radio inputs in a fieldset with a legend, so screen readers announce the
 * question and arrow keys move between options. Each option is a large tap target for mobile.
 */
export function RadioGroup({
  legend,
  name,
  options,
  value,
  onChange,
  error,
  hint,
  required,
  columns = 2,
}: {
  legend: ReactNode;
  name: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  columns?: 1 | 2 | 3 | 4;
}) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <fieldset aria-describedby={describedBy} aria-invalid={error ? true : undefined} aria-required={required || undefined}>
      <legend className="mb-2 text-[13px] font-medium text-slate-700">
        {legend}
        {required && <span className="ml-0.5 text-red-600" aria-hidden>*</span>}
      </legend>
      <div
        className={clsx(
          "grid grid-cols-1 gap-2",
          columns >= 2 && "sm:grid-cols-2",
          columns === 3 && "lg:grid-cols-3",
          columns === 4 && "lg:grid-cols-4",
        )}
      >
        {options.map((o) => (
          <label
            key={o.value}
            className={clsx(
              "flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-700 transition",
              "hover:border-slate-300 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15",
              value === o.value ? "border-brand-500 bg-brand-50/60 font-medium text-slate-900" : error ? "border-red-300" : "border-slate-200",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              required={required}
              className="h-4 w-4 shrink-0 border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hint && !error && <p id={`${name}-hint`} className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p id={`${name}-error`} className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </fieldset>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled || loading}
      className={clsx(
        "btn",
        size === "sm" ? "rounded-lg px-2.5 py-1.5 text-xs" : "rounded-xl px-3.5 py-2 text-sm",
        variant === "primary" && "bg-brand-600 text-white shadow-brand-600/25 hover:bg-brand-700",
        variant === "secondary" && "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
        variant === "danger" && "bg-rose-600 text-white hover:bg-rose-700",
        variant === "ghost" && "btn-ghost text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        className,
      )}
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />}
      {children}
    </button>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
      {message}
    </div>
  );
}
