"use client";
import { useId } from "react";
import { Info } from "lucide-react";
import clsx from "clsx";

/**
 * A small "i" next to a field label that explains the field. The explanation shows on hover and on keyboard focus
 * (Tab), and screen readers announce it. Safe inside a <label>: clicking it does not move focus to the input.
 */
export function InfoTip({ text, className, align = "center" }: { text: string; className?: string; align?: "center" | "left" }) {
  const id = useId();
  return (
    <span className={clsx("group/tip relative ml-1 inline-flex align-middle", className)}>
      <span
        tabIndex={0}
        role="button"
        aria-label="More information"
        aria-describedby={id}
        onClick={(e) => e.preventDefault()}
        className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-slate-400 hover:text-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span
        id={id}
        role="tooltip"
        className={clsx(
          "pointer-events-none invisible absolute bottom-full z-50 mb-2 w-64 rounded-lg bg-slate-900 px-3 py-2 text-xs font-normal leading-snug text-white opacity-0 shadow-lg transition",
          "group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100",
          align === "center" ? "left-1/2 -translate-x-1/2" : "left-0",
        )}
      >
        {text}
      </span>
    </span>
  );
}
