"use client";
import { useId, useRef, useState } from "react";
import clsx from "clsx";

const LABELS = ["1 star", "2 stars", "3 stars", "4 stars", "5 stars"];

/**
 * Five clickable stars (1–5). Accessible as a radio group: Tab focuses the group, the arrow keys (and Home / End)
 * move between the stars and highlight them, Enter or Space chooses the focused star. Hovering highlights the
 * stars up to the pointer. Each star is announced as "1 star" … "5 stars".
 */
export function StarPicker({
  value,
  onChange,
  label = "Rating",
  size = "md",
  disabled,
  describedBy,
}: {
  value: number | null;
  onChange: (rating: number) => void;
  /** accessible name of the group */
  label?: string;
  size?: "sm" | "md";
  disabled?: boolean;
  describedBy?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // the star that has keyboard focus (1–5); arrows move it, Enter / Space choose it
  const [focus, setFocus] = useState<number | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const shown = hover ?? focus ?? value ?? 0;
  const tabStop = value ?? 1;

  function move(to: number) {
    const n = Math.max(1, Math.min(5, to));
    setFocus(n);
    refs.current[n - 1]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent, n: number) {
    if (disabled) return;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        e.preventDefault();
        move(n + 1);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        e.preventDefault();
        move(n - 1);
        break;
      case "Home":
        e.preventDefault();
        move(1);
        break;
      case "End":
        e.preventDefault();
        move(5);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        onChange(n);
        break;
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      className="inline-flex items-center gap-0.5"
      onMouseLeave={() => setHover(null)}
    >
      {LABELS.map((text, i) => {
        const n = i + 1;
        const lit = n <= shown;
        return (
          <button
            key={n}
            id={`${id}-${n}`}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={text}
            title={text}
            disabled={disabled}
            tabIndex={n === (focus ?? tabStop) ? 0 : -1}
            onClick={() => onChange(n)}
            onMouseEnter={() => setHover(n)}
            onFocus={() => setFocus(n)}
            onBlur={() => setFocus(null)}
            onKeyDown={(e) => onKeyDown(e, n)}
            className={clsx(
              "rounded-md leading-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
              size === "sm" ? "px-0.5 text-lg" : "px-1 text-2xl",
              lit ? "text-amber-400" : "text-slate-300 hover:text-amber-200",
              focus === n && "scale-110",
            )}
          >
            <span aria-hidden>{lit ? "★" : "☆"}</span>
          </button>
        );
      })}
      <span className={clsx("ml-1.5 tabular-nums text-slate-600", size === "sm" ? "text-xs" : "text-sm")} aria-hidden>
        {shown ? `${shown}/5` : <span className="text-slate-400">Not rated</span>}
      </span>
    </div>
  );
}
