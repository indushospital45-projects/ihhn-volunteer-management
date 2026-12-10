// Lightweight SVG/CSS charts - no chart library needed.
import Link from "next/link";

export type { Datum } from "./client/donut-chart";
import type { Datum } from "./client/donut-chart";
// Interactive (hover / focus / tap) donut chart; used by every pie chart in the app.
export { DonutChart } from "./client/donut-chart";

export function BarList({ data, emptyText = "No data yet", color = "#3B5EEB" }: { data: (Datum & { href?: string })[]; emptyText?: string; color?: string }) {
  const max = Math.max(0, ...data.map((d) => d.value));
  if (!data.length || !max) return <p className="py-8 text-center text-sm text-slate-500">{emptyText}</p>;
  return (
    <ul className="space-y-2">
      {data.map((d) => (
        <li key={d.label} className="text-sm">
          <div className="mb-0.5 flex justify-between gap-2">
            {d.href ? (
              <Link href={d.href} className="truncate text-slate-700 hover:text-brand-700 hover:underline">{d.label}</Link>
            ) : (
              <span className="truncate text-slate-700">{d.label}</span>
            )}
            <span className="font-medium tabular-nums text-slate-800">{d.value}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${Math.max(2, (d.value / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
