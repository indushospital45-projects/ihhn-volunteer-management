import { requireUser } from "@/lib/auth";
import { canManageReference, canWrite, isGlobal } from "@/lib/permissions";
import { query } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import type { ImportEntity } from "@/lib/import-fields";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { ImportWizard } from "@/components/forms/import-wizard";
import { ExportPanel, TemplateButtons } from "@/components/forms/export-panel";

export const metadata = { title: "Import / Export" };

export default async function ImportExportPage() {
  const user = await requireUser();
  const entities: ImportEntity[] = canManageReference(user)
    ? ["volunteers", "chapters", "sub_chapters", "leadership"]
    : user.role === "chapter_lead"
      ? ["volunteers", "sub_chapters", "leadership"]
      : ["volunteers", "leadership"];
  const runs = canWrite(user)
    ? await query<{ id: string; entity: string; mode: string; file_name: string | null; total_rows: number; created_count: number; updated_count: number; skipped_count: number; error_count: number; created_at: string; user_name: string | null }>(
        `SELECT r.*, u.name AS user_name FROM import_runs r LEFT JOIN users u ON u.id = r.user_id
          ${isGlobal(user) ? "" : "WHERE r.user_id = $1"} ORDER BY r.created_at DESC LIMIT 20`,
        isGlobal(user) ? [] : [user.id],
      )
    : [];
  return (
    <>
      <PageHeader title="Import / Export" description="Bring existing affiliation and volunteer spreadsheets into the system, and download filtered data." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {canWrite(user) ? (
            <>
              <Card title="Import from Excel or CSV">
                <p className="mb-3 text-sm text-slate-600">
                  Works with the IHHN affiliation data-collection workbook: pick an affiliation tab, set the header row (6 for the affiliation lead, 12 for chapters) and the affiliation is filled in from the tab name.
                  To record the people as leads, type <b>Affiliation Lead</b> or <b>Chapter Lead</b> in the “Management role” field’s same-value box.
                  Every import is validated first; nothing is saved until you confirm.
                </p>
                <TemplateButtons entities={entities} />
              </Card>
              <ImportWizard entities={entities} />
            </>
          ) : (
            <Card title="Import"><p className="text-sm text-slate-600">Your account is read-only, so importing is not available.</p></Card>
          )}
        </div>
        <div className="space-y-6">
          <Card title="Export data">
            <p className="mb-2 text-xs text-slate-500">Exports include only records you are allowed to see. For filtered exports use the Export button on each list page.</p>
            <ExportPanel />
          </Card>
          {runs.length > 0 && (
            <Card title="Recent imports">
              <Table>
                <thead><tr><Th>File</Th><Th>Result</Th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <Td>
                        <div className="max-w-40 truncate font-medium">{r.file_name ?? "—"}</div>
                        <div className="text-xs text-slate-400">{r.entity.replace("_", "-")} · {r.mode} · {formatDateTime(r.created_at)}{r.user_name ? ` · ${r.user_name}` : ""}</div>
                      </Td>
                      <Td className="whitespace-nowrap text-xs">
                        {r.created_count} new · {r.updated_count} upd · {r.skipped_count} skip
                        {r.error_count > 0 && <div className="text-red-600">{r.error_count} errors</div>}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
