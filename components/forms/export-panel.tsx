"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/client/form";
import { useToast } from "@/components/client/toast";
import { downloadExport } from "@/components/client/export-button";
import { IMPORT_ENTITY_LABELS, IMPORT_FIELDS, type ImportEntity } from "@/lib/import-fields";

const EXPORTS: { entity: string; label: string; query?: string }[] = [
  { entity: "volunteers", label: "Volunteer directory" },
  { entity: "chapters", label: "Affiliations" },
  { entity: "sub-chapters", label: "Chapters" },
  { entity: "chapter-members", label: "Affiliation & chapter members (Board, Executive, Non-Executive)" },
  { entity: "leadership", label: "Management (active)", query: "status=active" },
  { entity: "leadership", label: "Management (full history)" },
  { entity: "programs", label: "Programs (with work areas and plan progress)" },
  { entity: "program-plan", label: "Program plans (all activities)" },
  { entity: "events", label: "Events (with ticket categories)" },
  { entity: "tasks", label: "Tasks & activities" },
  { entity: "age", label: "Age analytics by chapter", query: "level=sub_chapter" },
  { entity: "age", label: "Age analytics by affiliation", query: "level=chapter" },
];

export function ExportPanel() {
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  async function go(i: number, format: "csv" | "xlsx") {
    const e = EXPORTS[i];
    setBusy(`${i}${format}`);
    const err = await downloadExport(e.entity, e.query ?? "", format);
    setBusy(null);
    toast(err ?? "Export downloaded", err ? "error" : "success");
  }
  return (
    <ul className="divide-y divide-slate-100">
      {EXPORTS.map((e, i) => (
        <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
          <span className="text-sm text-slate-700">{e.label}</span>
          <span className="flex gap-2">
            <Button variant="secondary" loading={busy === `${i}xlsx`} onClick={() => go(i, "xlsx")}><Download className="h-4 w-4" /> Excel</Button>
            <Button variant="secondary" loading={busy === `${i}csv`} onClick={() => go(i, "csv")}>CSV</Button>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TemplateButtons({ entities }: { entities: ImportEntity[] }) {
  async function download(entity: ImportEntity) {
    const XLSX = await import("xlsx");
    const fields = IMPORT_FIELDS[entity];
    const ws = XLSX.utils.aoa_to_sheet([fields.map((f) => f.label + (f.required ? " *" : ""))]);
    ws["!cols"] = fields.map((f) => ({ wch: Math.max(14, f.label.length + 4) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data");
    const help = XLSX.utils.aoa_to_sheet([["Field", "Required", "Notes"], ...fields.map((f) => [f.label, f.required ? "Yes" : "", f.help ?? ""])]);
    XLSX.utils.book_append_sheet(wb, help, "Field guide");
    XLSX.writeFile(wb, `ihhn-import-template-${entity}.xlsx`);
  }
  return (
    <div className="flex flex-wrap gap-2">
      {entities.map((e) => (
        <Button key={e} variant="ghost" onClick={() => download(e)}>
          <Download className="h-4 w-4" /> {IMPORT_ENTITY_LABELS[e].split(" (")[0]} template
        </Button>
      ))}
    </div>
  );
}
