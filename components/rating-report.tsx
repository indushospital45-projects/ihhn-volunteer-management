// Top-rated volunteers (Dashboard and Reports → Volunteer profiles). Shown to administrators and leads only.
import Link from "next/link";
import type { TopRatedRow } from "@/lib/data/ratings";
import { RatingAverage, RatingStars } from "./rating";

export function TopRatedList({ rows, compact = false }: { rows: TopRatedRow[]; compact?: boolean }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-slate-500">No rated volunteers for these filters yet.</p>;
  return (
    <ol className="divide-y divide-slate-100">
      {rows.map((r, i) => (
        <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
          <span className="w-5 shrink-0 text-right text-xs tabular-nums text-slate-400">{i + 1}.</span>
          <div className="min-w-0 flex-1">
            <Link href={`/volunteers/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.full_name}</Link>
            {!compact && <span className="text-xs text-slate-400"> · {r.volunteer_code}</span>}
            <div className="truncate text-xs text-slate-500">{r.chapter_name}{r.sub_chapter_name ? ` / ${r.sub_chapter_name}` : ""}</div>
          </div>
          <div className="flex shrink-0 flex-col items-end">
            <RatingStars rating={r.current_rating} size="xs" />
            <RatingAverage average={r.average_rating} count={r.rating_count} className="text-[11px]" />
          </div>
        </li>
      ))}
    </ol>
  );
}
