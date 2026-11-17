import { requireUser } from "@/lib/auth";
import { listLeadership, listRoles } from "@/lib/data/leadership";
import { getUnitOptions } from "@/lib/data/units";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canManageUnit, canWrite } from "@/lib/permissions";
import { enumParam, strParam, uuidParam } from "@/lib/page-helpers";
import { Card, PageHeader, StatCard } from "@/components/ui";
import { LeadershipTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { AssignLeaderButton } from "@/components/forms/leadership-forms";

export const metadata = { title: "Leadership" };

export default async function LeadershipPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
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
  const vols = writeUnits ? await volunteerOptions(user) : [];
  const active = rows.filter((r) => r.status === "active");
  return (
    <>
      <PageHeader
        title="Leadership"
        description="Chapter leads, sub-chapter leads, coordinators and other positions – current and historical."
        actions={
          <>
            <ExportButton entity="leadership" extra={{ status: status ?? "" }} />
            {writeUnits && writeUnits.chapters.length > 0 && <AssignLeaderButton roles={roles} volunteers={vols} units={writeUnits} />}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Positions shown" value={rows.length} />
        <StatCard label="Active chapter-level" value={active.filter((r) => !r.sub_chapter_id).length} />
        <StatCard label="Active sub-chapter-level" value={active.filter((r) => r.sub_chapter_id).length} />
        <StatCard label="Roles configured" value={roles.length} hint="Manage roles in Settings" href="/settings?tab=roles" />
      </div>
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Leader name…" },
          { name: "status", label: "Status", type: "select", emptyLabel: "Active positions", options: [{ value: "ended", label: "Ended (history)" }, { value: "all", label: "Active and ended" }] },
          { name: "role", label: "Roles", type: "select", options: roles.map((r) => ({ value: r.id, label: r.name })) },
          { name: "chapter", label: "Main chapters", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Sub-chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
        ]}
      />
      <Card title={status === "ended" ? "Past positions" : status === null ? "All positions" : "Active positions"}>
        <LeadershipTable rows={rows} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} empty="No leadership positions match these filters." />
      </Card>
    </>
  );
}
