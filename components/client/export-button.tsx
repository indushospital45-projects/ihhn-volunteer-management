"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import { api } from "./api";
import { useToast } from "./toast";

interface ExportPayload {
  columns: { key: string; label: string }[];
  rows: Record<string, unknown>[];
  fileName: string;
  sheetName?: string;
  /** further sheets (Excel) or sections after a blank line (CSV) */
  extraSheets?: { name: string; columns: { key: string; label: string }[]; rows: Record<string, unknown>[] }[];
}

function toCell(v: unknown): string | number {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

export async function downloadExport(entity: string, query: string, format: "csv" | "xlsx"): Promise<string | null> {
  const res = await api<ExportPayload>(`/api/export/${entity}${query ? `?${query}` : ""}`);
  if (!res.ok) return res.error;
  const { columns, rows, fileName, sheetName, extraSheets = [] } = res.data;
  const XLSX = await import("xlsx");
  const toAoa = (cols: { key: string; label: string }[], data: Record<string, unknown>[]) => [cols.map((c) => c.label), ...data.map((r) => cols.map((c) => toCell(r[c.key])))];
  const sheet = (cols: { key: string; label: string }[], data: Record<string, unknown>[]) => {
    const s = XLSX.utils.aoa_to_sheet(toAoa(cols, data));
    s["!cols"] = cols.map((c) => ({ wch: Math.min(40, Math.max(10, c.label.length + 2)) }));
    return s;
  };
  const ws = sheet(columns, rows);
  if (format === "csv") {
    // extra sheets follow as their own sections: a blank line, a title line, then their header and rows
    const sections = extraSheets.map((x) => `\n${x.name}\n${XLSX.utils.sheet_to_csv(sheet(x.columns, x.rows))}`);
    const csv = [XLSX.utils.sheet_to_csv(ws), ...sections].join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fileName}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  } else {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, (sheetName ?? entity).slice(0, 30));
    for (const x of extraSheets) XLSX.utils.book_append_sheet(wb, sheet(x.columns, x.rows), x.name.slice(0, 30));
    XLSX.writeFile(wb, `${fileName}.xlsx`);
  }
  return null;
}

function Inner({ entity, label, extra }: { entity: string; label: string; extra?: Record<string, string> }) {
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function run(format: "csv" | "xlsx") {
    setOpen(false);
    setBusy(true);
    const q = new URLSearchParams(params.toString());
    q.delete("page");
    for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
    const err = await downloadExport(entity, q.toString(), format);
    setBusy(false);
    if (err) toast(err, "error");
    else toast("Export downloaded");
  }
  return (
    <div className="relative">
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen((o) => !o)}
        className="btn rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      >
        <Download className="h-4 w-4" /> {busy ? "Preparing…" : label}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-44 overflow-hidden rounded-xl border border-slate-200/80 bg-white p-1 shadow-xl shadow-slate-900/10" onMouseLeave={() => setOpen(false)}>
          <button type="button" onClick={() => run("xlsx")} className="tap block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-50">Excel (.xlsx)</button>
          <button type="button" onClick={() => run("csv")} className="tap block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-50">CSV (.csv)</button>
        </div>
      )}
    </div>
  );
}

/** Exports the current page's filtered data (filters are read from the URL). */
export function ExportButton(props: { entity: string; label?: string; extra?: Record<string, string> }) {
  return (
    <Suspense fallback={null}>
      <Inner entity={props.entity} label={props.label ?? "Export"} extra={props.extra} />
    </Suspense>
  );
}
