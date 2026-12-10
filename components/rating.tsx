// Star rating display (server or client). Gold filled / grey empty stars plus the number, e.g. "★★★★☆ 4/5".
import clsx from "clsx";

export function RatingStars({
  rating,
  size = "sm",
  showNumber = true,
  className,
}: {
  /** 1–5, or null / 0 for "Not rated yet" */
  rating: number | null | undefined;
  size?: "xs" | "sm" | "md" | "lg";
  showNumber?: boolean;
  className?: string;
}) {
  const text = size === "lg" ? "text-xl" : size === "md" ? "text-base" : size === "xs" ? "text-xs" : "text-sm";
  if (!rating) return <span className={clsx("whitespace-nowrap text-slate-400", size === "xs" ? "text-xs" : "text-sm", className)}>Not rated yet</span>;
  const n = Math.max(1, Math.min(5, Math.round(rating)));
  return (
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap", className)} title={`${n} out of 5 stars`}>
      <span className={clsx("leading-none tracking-tight", text)} aria-hidden>
        <span className="text-amber-400">{"★".repeat(n)}</span>
        <span className="text-slate-300">{"☆".repeat(5 - n)}</span>
      </span>
      {/* the visible number doubles as the accessible value */}
      <span className={clsx("font-medium tabular-nums text-slate-700", size === "xs" ? "text-[11px]" : "text-xs")}>
        <span className="sr-only">Rating </span>
        {n}/5
      </span>
    </span>
  );
}

/** "Average 4.2 from 5 ratings" (nothing when there are no ratings). */
export function RatingAverage({ average, count, className }: { average: number | null | undefined; count: number | null | undefined; className?: string }) {
  if (!count || average === null || average === undefined) return null;
  return (
    <span className={clsx("text-xs text-slate-500", className)}>
      Average {Number(average).toFixed(1)} from {count} rating{count === 1 ? "" : "s"}
    </span>
  );
}
