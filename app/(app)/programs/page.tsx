import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listPrograms } from "@/lib/data/programs";
import { canManageReference } from "@/lib/permissions";
import { PROGRAM_STATUSES, PROGRAM_STATUS_LABELS } from "@/lib/constants";
import { enumParam, strParam } from "@/lib/page-helpers";
import { formatDate } from "@/lib/format";
import { Badge, EmptyState, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { EditLink } from "@/components/client/edit-link";
import { DeleteButton } from "@/components/client/action-button";
import { RowLink } from "@/components/client/row-link";

export const metadata = { title: "Programs" };

export default async function ProgramsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const archived = sp.archived === "1";
  const rows = await listPrograms(user, { includeArchived: archived, q: strParam(sp.q), status: enumParam(sp.status, PROGRAM_STATUSES) });
  const admin = canManageReference(user);
  return (
    <>
      <PageHeader
        title="Programs"
        description="IHHN programs and the chapters and sub-chapters that support them."
        actions={
          <>
            <Link href={archived ? "/programs" : "/programs?archived=1"} className="text-sm text-brand-700 hover:underline">{archived ? "Hide archived" : "Show archived"}</Link>
            <ExportButton entity="programs" />
            {admin && <EditLink href="/programs/new" create label="New program" size="md" />}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Program name…" },
          { name: "status", label: "Statuses", type: "select", options: PROGRAM_STATUSES.map((s) => ({ value: s, label: PROGRAM_STATUS_LABELS[s] })) },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title="No programs yet" description={admin ? "Create the programs your chapters support, then link them to chapters and sub-chapters." : "Programs are created by administrators."} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Program</Th>
              <Th>Status</Th>
              <Th>Coordinator</Th>
              <Th className="text-right">Linked units</Th>
              <Th className="text-right">Volunteers</Th>
              <Th className="text-right">Open tasks</Th>
              <Th>Dates</Th>
              {admin && <Th className="text-right">Actions</Th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <RowLink key={p.id} href={`/programs/${p.id}`}>
                <Td>
                  <Link href={`/programs/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.name}</Link>
                  {p.is_archived && <span className="ml-2"><Badge>Archived</Badge></span>}
                  {p.description && <div className="line-clamp-1 text-xs text-slate-500">{p.description}</div>}
                </Td>
                <Td><StatusBadge status={p.status} /></Td>
                <Td>{p.coordinator_name ?? "—"}</Td>
                <Td className="text-right tabular-nums">{p.units}</Td>
                <Td className="text-right tabular-nums">{p.volunteers}</Td>
                <Td className="text-right tabular-nums">{p.open_tasks}</Td>
                <Td className="whitespace-nowrap text-xs">{p.start_date ? `${formatDate(p.start_date)} – ${p.end_date ? formatDate(p.end_date) : "ongoing"}` : "—"}</Td>
                {admin && (
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <EditLink href={`/programs/${p.id}/edit`} />
                      <DeleteButton
                        url={`/api/programs/${p.id}`}
                        what="program"
                        name={p.name}
                        iconOnly
                        deactivate={p.is_archived ? undefined : { url: `/api/programs/${p.id}`, body: { is_archived: true }, label: "Archive instead", success: "Program archived" }}
                      />
                    </div>
                  </Td>
                )}
              </RowLink>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
