"use client";
// Donut / pie chart with hover details: hovering (or focusing, or tapping) a slice or its legend row
// highlights it, shows its value and share in the centre, and a tooltip follows the pointer.
import { useRef, useState } from "react";
import { CHART_COLORS } from "@/lib/constants";
import { pct } from "@/lib/format";

export interface Datum {
  label: string;
  value: number;
}

const R = 70;
const C = 2 * Math.PI * R;
const STROKE = 34;

function short(text: string, max = 18) {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

export function DonutChart({
  data,
  size = 180,
  centerLabel,
  emptyText = "No data yet",
}: {
  data: Datum[];
  size?: number;
  centerLabel?: string;
  emptyText?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return <p className="py-8 text-center text-sm text-slate-500">{emptyText}</p>;

  const color = (i: number) => CHART_COLORS[i % CHART_COLORS.length];
  const cur = active !== null ? data[active] : null;

  function track(e: React.PointerEvent) {
    const r = box.current?.getBoundingClientRect();
    if (r) setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
  }
  function clear() {
    setActive(null);
    setPos(null);
  }

  let offset = 0;
  return (
    <div ref={box} className="relative flex flex-col items-center gap-4 sm:flex-row sm:items-center" onPointerLeave={clear}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        role="img"
        aria-label={data.map((d) => `${d.label}: ${d.value} (${pct(d.value, total)})`).join(", ")}
        className="shrink-0 overflow-visible"
      >
        <g transform="rotate(-90 100 100)">
          {data.map((d, i) => {
            const len = (d.value / total) * C;
            const dim = active !== null && active !== i;
            const el = (
              <circle
                key={d.label}
                cx="100"
                cy="100"
                r={R}
                fill="none"
                stroke={color(i)}
                strokeWidth={active === i ? STROKE + 8 : STROKE}
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-offset}
                opacity={dim ? 0.3 : 1}
                tabIndex={0}
                aria-label={`${d.label}: ${d.value} (${pct(d.value, total)})`}
                className="cursor-pointer outline-none transition-[opacity,stroke-width] duration-150"
                onPointerEnter={(e) => {
                  setActive(i);
                  track(e);
                }}
                onPointerMove={track}
                onClick={() => setActive((a) => (a === i ? null : i))}
                onFocus={() => setActive(i)}
                onBlur={clear}
              />
            );
            offset += len;
            return el;
          })}
        </g>
        <text x="100" y={cur ? 94 : 98} textAnchor="middle" className="pointer-events-none fill-slate-800" style={{ fontSize: 26, fontWeight: 600 }}>
          {cur ? cur.value : total}
        </text>
        {cur ? (
          <>
            <text x="100" y="114" textAnchor="middle" className="pointer-events-none fill-slate-600" style={{ fontSize: 13, fontWeight: 600 }}>
              {pct(cur.value, total)}
            </text>
            <text x="100" y="130" textAnchor="middle" className="pointer-events-none fill-slate-500" style={{ fontSize: 11 }}>
              {short(cur.label)}
            </text>
          </>
        ) : (
          <text x="100" y="120" textAnchor="middle" className="pointer-events-none fill-slate-500" style={{ fontSize: 12 }}>
            {centerLabel ?? "total"}
          </text>
        )}
      </svg>

      <ul className="space-y-0.5 text-sm">
        {data.map((d, i) => (
          <li
            key={d.label}
            tabIndex={0}
            className={`flex cursor-default items-center gap-2 rounded-md px-1.5 py-1 outline-none transition-colors ${
              active === i ? "bg-slate-100" : ""
            } ${active !== null && active !== i ? "opacity-50" : ""}`}
            onPointerEnter={() => {
              setActive(i);
              setPos(null);
            }}
            onFocus={() => setActive(i)}
            onBlur={clear}
          >
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: color(i) }} />
            <span className="text-slate-700">{d.label}</span>
            <span className="ml-auto pl-3 font-medium tabular-nums text-slate-800">
              {d.value} <span className="font-normal text-slate-500">({pct(d.value, total)})</span>
            </span>
          </li>
        ))}
      </ul>

      {cur && pos && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-20 min-w-[9rem] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: pos.x + 14, top: pos.y + 14 }}
        >
          <div className="mb-1 flex items-center gap-2 font-semibold text-slate-800">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color(active!) }} />
            {cur.label}
          </div>
          <div className="flex justify-between gap-4 text-slate-600">
            <span>Count</span>
            <span className="font-medium tabular-nums text-slate-800">{cur.value}</span>
          </div>
          <div className="flex justify-between gap-4 text-slate-600">
            <span>Share</span>
            <span className="font-medium tabular-nums text-slate-800">{pct(cur.value, total)}</span>
          </div>
          <div className="flex justify-between gap-4 text-slate-600">
            <span>Of total</span>
            <span className="font-medium tabular-nums text-slate-800">
              {cur.value} / {total}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
