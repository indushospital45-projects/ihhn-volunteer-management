import { requireUser } from "@/lib/auth";
import { listLeadership, listRoles } from "@/lib/data/leadership";
import { getUnitOptions } from "@/lib/data/units";
import { canManageUnit, canWrite, canViewRatings } from "@/lib/permissions";
import { enumParam, strParam, uuidParam } from "@/lib/page-helpers";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { LeadershipTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { EditLink } from "@/components/client/edit-link";

export const metadata = { title: "Management" };

export default async function ManagementPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const status = sp.status === "all" ? null : enumParam(sp.status, ["active", "ended"] as const) ?? "active";
  const rows = await listLeadership(user, {
    status,
    roleId: uuidParam(sp.role),
    chapterId: uuidParam(sp.chapter),
    subChapterId: uuidParam(sp.sub),
    q: strParam(sp.q),
  });
  const roles = await listRoles();
  const units = await getUnitOptions(user, "read");
  const writeUnits = canWrite(user) ? await getUnitOptions(user, "write") : null;
  const active = rows.filter((r) => r.status === "active");
  return (
    <>
      <PageHeader
        title="Management"
        description="Affiliation leads, chapter leads, coordinators and other management roles – current and historical."
        actions={
          <>
            <ExportButton entity="leadership" extra={{ status: status ?? "" }} />
            {writeUnits && writeUnits.chapters.length > 0 && <EditLink href="/management/new" create label="Assign management role" size="md" />}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Roles shown" value={rows.length} />
        <StatCard label="Active affiliation-level" value={active.filter((r) => !r.sub_chapter_id).length} />
        <StatCard label="Active chapter-level" value={active.filter((r) => r.sub_chapter_id).length} />
        <StatCard label="Management roles configured" value={roles.length} hint="Manage roles in Settings" href="/settings?tab=roles" />
      </div>
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Name…" },
          { name: "status", label: "Status", type: "select", emptyLabel: "Active roles", options: [{ value: "ended", label: "Ended (history)" }, { value: "all", label: "Active and ended" }] },
          { name: "role", label: "Roles", type: "select", options: roles.map((r) => ({ value: r.id, label: r.name })) },
          { name: "chapter", label: "Affiliations", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
        ]}
      />
      <Card title={status === "ended" ? "Past management roles" : status === null ? "All management roles" : "Active management roles"}>
        <LeadershipTable showRating={canViewRatings(user)} rows={rows} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} empty="No management roles match these filters." />
      </Card>
    </>
  );
}
