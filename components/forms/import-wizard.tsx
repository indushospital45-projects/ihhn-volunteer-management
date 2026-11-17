"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileUp, Info } from "lucide-react";
import { Button, Field, FormError, Select } from "@/components/client/form";
import { api } from "@/components/client/api";
import { useToast } from "@/components/client/toast";
import {
  autoMap,
  IMPORT_BATCH_SIZE,
  IMPORT_ENTITY_LABELS,
  IMPORT_FIELDS,
  type ImportEntity,
  type ImportMode,
} from "@/lib/import-fields";

type Cell = string | number | boolean | null;
interface RowResult {
  row: number;
  status: "created" | "updated" | "skipped" | "error";
  message?: string;
  warnings?: string[];
}
type Step = "upload" | "map" | "validated" | "done";

const MODE_HELP: Record<ImportMode, string> = {
  create: "Create new records only. Rows that match an existing record are skipped – nothing is overwritten.",
  update: "Update existing records only (matched by Volunteer ID or email, or by name for chapters). Rows without a match are reported as errors. Empty cells never erase existing data.",
  upsert: "Create new records and update matching ones. Empty cells never erase existing data.",
};

function cellToString(v: unknown): Cell {
  if (v === null || v === undefined) return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

export function ImportWizard({ entities }: { entities: ImportEntity[] }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<Step>("upload");
  const [entity, setEntity] = useState<ImportEntity>(entities[0]);
  const [mode, setMode] = useState<ImportMode>("create");
  const [fileName, setFileName] = useState<string | null>(null);
  const [sheets, setSheets] = useState<{ name: string; rows: Cell[][] }[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [headerRow, setHeaderRow] = useState(1);
  const [lastRow, setLastRow] = useState<number | "">("");
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [results, setResults] = useState<RowResult[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [createSubs, setCreateSubs] = useState(false);

  const fields = IMPORT_FIELDS[entity];
  const sheet = sheets[sheetIdx];
  const headers = useMemo(() => (sheet?.rows[headerRow - 1] ?? []).map((h) => String(h ?? "").trim()), [sheet, headerRow]);
  const dataRows = useMemo(() => {
    if (!sheet) return [] as { row: number; cells: Cell[] }[];
    const end = lastRow === "" ? sheet.rows.length : Math.min(sheet.rows.length, Number(lastRow));
    const out: { row: number; cells: Cell[] }[] = [];
    for (let i = headerRow; i < end; i++) out.push({ row: i + 1, cells: sheet.rows[i] ?? [] });
    return out;
  }, [sheet, headerRow, lastRow]);

  function detectHeader(rows: Cell[][], ent: ImportEntity): number {
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const m = autoMap(ent, (rows[i] ?? []).map((c) => String(c ?? "")));
      if (Object.keys(m).length >= 2) return i + 1;
    }
    return 1;
  }

  /** Last data row before another table (a repeated header row) in the same sheet, or "" for the end. */
  function detectLastRow(rows: Cell[][], h: number, ent: ImportEntity): number | "" {
    const headerCount = Object.keys(autoMap(ent, (rows[h - 1] ?? []).map((c) => String(c ?? "")))).length;
    for (let i = h; i < rows.length; i++) {
      const m = autoMap(ent, (rows[i] ?? []).map((c) => String(c ?? "")));
      if (headerCount >= 2 && Object.keys(m).length >= Math.min(3, headerCount)) {
        // stop at the last non-empty row above the next header
        let j = i - 1;
        while (j >= h && (rows[j] ?? []).filter((c) => c !== null && String(c).trim() !== "").length <= 1) j--;
        return j + 1;
      }
    }
    return "";
  }

  function applySheet(list: { name: string; rows: Cell[][] }[], idx: number, ent: ImportEntity) {
    const rows = list[idx]?.rows ?? [];
    const h = detectHeader(rows, ent);
    setHeaderRow(h);
    setLastRow(detectLastRow(rows, h, ent));
    setMapping(autoMap(ent, (rows[h - 1] ?? []).map((c) => String(c ?? ""))));
    // A per-chapter tab such as "Germany & Sub-Chapters" implies the main chapter.
    const m = list[idx]?.name.match(/^(.+?)\s*&\s*sub-?chapters?$/i);
    setFixed(m && IMPORT_FIELDS[ent].some((f) => f.key === "chapter") ? { chapter: m[1].trim() } : {});
  }

  async function onFile(file: File) {
    setError(null);
    if (file.size > 15 * 1024 * 1024) return setError("File is larger than 15 MB. Split it into smaller files.");
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: false, raw: false });
      const list = wb.SheetNames.filter((n) => n.toLowerCase() !== "lists").map((name) => {
        const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true });
        return { name, rows: raw.map((r) => (Array.isArray(r) ? r.map(cellToString) : [])) };
      });
      if (!list.length) throw new Error("The file has no worksheets.");
      setFileName(file.name);
      setSheets(list);
      const first = Math.max(0, list.findIndex((s) => s.rows.some((r) => r.filter((c) => c !== null && c !== "").length >= 3)));
      setSheetIdx(first);
      applySheet(list, first, entity);
      setResults([]);
      setStep("map");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file. Use .xlsx, .xls or .csv.");
    } finally {
      setBusy(false);
    }
  }

  function buildRows() {
    return dataRows.map((r) => {
      const values: Record<string, Cell> = {};
      for (const f of fields) {
        if (fixed[f.key]?.trim()) values[f.key] = fixed[f.key].trim();
        else if (mapping[f.key] !== undefined) values[f.key] = r.cells[mapping[f.key]] ?? null;
      }
      return { row: r.row, values };
    });
  }

  const missingRequired = fields.filter((f) => f.required && mapping[f.key] === undefined && !fixed[f.key]?.trim());

  async function run(dryRun: boolean) {
    setError(null);
    const rows = buildRows();
    if (!rows.length) return setError("No data rows below the header row.");
    setBusy(true);
    const all: RowResult[] = [];
    setProgress({ done: 0, total: rows.length });
    for (let i = 0; i < rows.length; i += IMPORT_BATCH_SIZE) {
      const batch = rows.slice(i, i + IMPORT_BATCH_SIZE);
      const res = await api<{ results: RowResult[] }>("/api/import", "POST", { entity, mode, dryRun, fileName, rows: batch, createMissingSubChapters: entity === "volunteers" && createSubs });
      if (!res.ok) {
        setBusy(false);
        setProgress(null);
        setError(`${res.error} (rows ${batch[0].row}–${batch[batch.length - 1].row}). ${dryRun ? "" : "Earlier batches were saved."}`);
        if (!dryRun) setResults(all);
        return;
      }
      all.push(...res.data.results);
      setProgress({ done: Math.min(rows.length, i + IMPORT_BATCH_SIZE), total: rows.length });
    }
    setBusy(false);
    setProgress(null);
    setResults(all);
    setStep(dryRun ? "validated" : "done");
    if (!dryRun) {
      toast("Import finished");
      router.refresh();
    }
  }

  function downloadErrors() {
    const bad = results.filter((r) => r.status === "error" || r.warnings?.length);
    const csv = ["Row,Status,Message,Warnings", ...bad.map((r) => [r.row, r.status, r.message ?? "", (r.warnings ?? []).join(" | ")].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `import-report-${fileName ?? "file"}.csv`;
    a.click();
  }

  const counts = (s: RowResult["status"]) => results.filter((r) => r.status === s).length;
  const preview = dataRows.slice(0, 8);

  return (
    <div className="space-y-6">
      <FormError message={error} />
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">1 · What are you importing?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Data type">
            <Select
              value={entity}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.value as ImportEntity;
                setEntity(next);
                if (sheets.length) applySheet(sheets, sheetIdx, next);
                setResults([]);
                if (step !== "upload") setStep("map");
              }}
            >
              {entities.map((e) => <option key={e} value={e}>{IMPORT_ENTITY_LABELS[e]}</option>)}
            </Select>
          </Field>
          <Field label="Import behaviour" hint={MODE_HELP[mode]}>
            <Select value={mode} disabled={busy || entity === "leadership"} onChange={(e) => { setMode(e.target.value as ImportMode); setResults([]); if (step !== "upload") setStep("map"); }}>
              <option value="create">Create new only (skip existing)</option>
              <option value="update">Update existing only</option>
              <option value="upsert">Create and update</option>
            </Select>
          </Field>
        </div>
        {entity === "volunteers" && (
          <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={createSubs} onChange={(e) => { setCreateSubs(e.target.checked); setResults([]); if (step !== "upload") setStep("map"); }} />
            <span>Create sub-chapters that do not exist yet (named in the Sub-chapter column). Requires main-chapter rights.</span>
          </label>
        )}
        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 p-6 text-center hover:border-brand-400">
          <FileUp className="h-8 w-8 text-brand-600" />
          <span className="text-sm font-medium text-slate-700">{fileName ? `Selected: ${fileName}` : "Choose an Excel (.xlsx, .xls) or CSV file"}</span>
          <span className="text-xs text-slate-500">The file is read in your browser; only the mapped columns are sent to the server.</span>
          <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
      </section>

      {step !== "upload" && sheet && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">2 · Worksheet & columns</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Worksheet">
              <Select value={String(sheetIdx)} onChange={(e) => { const i = Number(e.target.value); setSheetIdx(i); applySheet(sheets, i, entity); setResults([]); setStep("map"); }}>
                {sheets.map((s, i) => <option key={s.name} value={i}>{s.name} ({s.rows.length} rows)</option>)}
              </Select>
            </Field>
            <Field label="Header row number" hint="The row that contains the column names">
              <input type="number" min={1} max={sheet.rows.length} value={headerRow} onChange={(e) => { const h = Math.max(1, Number(e.target.value) || 1); setHeaderRow(h); setLastRow(detectLastRow(sheet.rows, h, entity)); setMapping(autoMap(entity, (sheet.rows[h - 1] ?? []).map((c) => String(c ?? "")))); setStep("map"); }} className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </Field>
            <Field label="Last data row (optional)" hint="Stop before another table in the same sheet">
              <input type="number" min={headerRow + 1} value={lastRow} onChange={(e) => { setLastRow(e.target.value ? Number(e.target.value) : ""); setStep("map"); }} className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </Field>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">Field</th>
                  <th className="py-2 pr-3">Take from column</th>
                  <th className="py-2">…or use the same value for every row</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fields.map((f) => (
                  <tr key={f.key}>
                    <td className="py-2 pr-3 align-top">
                      <span className="font-medium text-slate-800">{f.label}</span>
                      {f.required && <span className="ml-0.5 text-red-600">*</span>}
                      {f.help && <div className="text-xs text-slate-500">{f.help}</div>}
                    </td>
                    <td className="py-2 pr-3 align-top">
                      <select
                        value={mapping[f.key] ?? ""}
                        onChange={(e) => { setMapping((m) => { const n = { ...m }; if (e.target.value === "") delete n[f.key]; else n[f.key] = Number(e.target.value); return n; }); setStep("map"); }}
                        className="w-full min-w-48 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      >
                        <option value="">— not imported —</option>
                        {headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                      </select>
                    </td>
                    <td className="py-2 align-top">
                      <input
                        value={fixed[f.key] ?? ""}
                        onChange={(e) => { setFixed((x) => ({ ...x, [f.key]: e.target.value })); setStep("map"); }}
                        placeholder={f.key === "chapter" ? "e.g. Germany" : ""}
                        className="w-full min-w-40 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="mb-2 mt-6 text-sm font-semibold text-slate-700">Preview ({dataRows.length} data rows)</h3>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-2 py-1.5 text-left">Row</th>
                  {fields.filter((f) => mapping[f.key] !== undefined || fixed[f.key]).map((f) => <th key={f.key} className="whitespace-nowrap px-2 py-1.5 text-left">{f.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.map((r) => (
                  <tr key={r.row}>
                    <td className="px-2 py-1 text-slate-400">{r.row}</td>
                    {fields.filter((f) => mapping[f.key] !== undefined || fixed[f.key]).map((f) => (
                      <td key={f.key} className="max-w-48 truncate px-2 py-1">{fixed[f.key]?.trim() ? fixed[f.key] : String(r.cells[mapping[f.key]] ?? "")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {missingRequired.length > 0 && (
            <p className="mt-3 text-sm text-red-600">Map or fill the required field(s): {missingRequired.map((f) => f.label).join(", ")}</p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {progress && <span className="text-sm text-slate-500">Processing {progress.done} / {progress.total}…</span>}
            <Button variant="secondary" onClick={() => run(true)} loading={busy && step === "map"} disabled={missingRequired.length > 0 || busy}>Validate (no changes saved)</Button>
          </div>
        </section>
      )}

      {(step === "validated" || step === "done") && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">3 · {step === "done" ? "Import summary" : "Validation result"}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(["created", "updated", "skipped", "error"] as const).map((s) => (
              <div key={s} className={`rounded-lg border p-3 ${s === "error" && counts(s) ? "border-red-200 bg-red-50" : "border-slate-200"}`}>
                <p className="text-xs uppercase text-slate-500">{step === "done" ? { created: "Created", updated: "Updated", skipped: "Skipped", error: "Errors" }[s] : { created: "Will be created", updated: "Will be updated", skipped: "Will be skipped", error: "Errors" }[s]}</p>
                <p className="text-2xl font-semibold text-slate-800">{counts(s)}</p>
              </div>
            ))}
          </div>
          {results.some((r) => r.status === "error" || r.warnings?.length) && (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">Rows needing attention</h3>
                <Button variant="ghost" onClick={downloadErrors}>Download report (CSV)</Button>
              </div>
              <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
                <table className="min-w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {results.filter((r) => r.status === "error" || r.warnings?.length).map((r) => (
                      <tr key={r.row}>
                        <td className="w-16 px-3 py-2 align-top text-slate-500">Row {r.row}</td>
                        <td className="px-3 py-2">
                          {r.status === "error" ? (
                            <span className="flex items-start gap-1 text-red-700"><Info className="mt-0.5 h-4 w-4 shrink-0" />{r.message}</span>
                          ) : (
                            <span className="text-slate-700">{r.status}{r.message ? ` – ${r.message}` : ""}</span>
                          )}
                          {r.warnings?.map((w, i) => <div key={i} className="text-xs text-orange-700">⚠ {w}</div>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {step === "validated" ? (
            <div className="mt-4 flex flex-col items-end gap-2">
              <p className="text-sm text-slate-600">
                Mode: <b>{{ create: "create new only", update: "update existing only", upsert: "create and update" }[mode]}</b>. Rows with errors will not be imported; all other rows will be saved.
              </p>
              <Button onClick={() => run(false)} loading={busy} disabled={counts("created") + counts("updated") === 0}>
                Confirm import of {counts("created") + counts("updated")} row(s)
              </Button>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm text-brand-700"><Check className="h-5 w-5" /> Import complete. It has been recorded in the audit log.</p>
              <Button variant="secondary" onClick={() => { setStep("upload"); setSheets([]); setFileName(null); setResults([]); }}>Import another file</Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
