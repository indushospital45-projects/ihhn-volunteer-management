import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listVolunteers } from "@/lib/data/volunteers";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { canWrite, canManageUnit } from "@/lib/permissions";
import { ONBOARDING_LABELS, ONBOARDING_STATUSES, VOLUNTEER_STATUSES, VOLUNTEER_STATUS_LABELS } from "@/lib/constants";
import { dateParam, enumParam, qs, strParam, uuidParam } from "@/lib/page-helpers";
import { LinkButton, PageHeader, Pagination } from "@/components/ui";
import { VolunteerTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";

export const metadata = { title: "Volunteers" };

type SP = Record<string, string | undefined>;

export default async function VolunteersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const filters = {
    q: strParam(sp.q),
    chapterId: uuidParam(sp.chapter),
    subChapterId: uuidParam(sp.sub),
    status: enumParam(sp.status, VOLUNTEER_STATUSES),
    onboarding: enumParam(sp.onboarding, ONBOARDING_STATUSES),
    designation: strParam(sp.designation),
    programId: uuidParam(sp.program),
    from: dateParam(sp.from),
    to: dateParam(sp.to),
  };
  const sort = enumParam(sp.sort, ["name", "code", "chapter", "start", "updated", "status"] as const) ?? "name";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listVolunteers(user, filters, { sort, dir, page, pageSize: 25 });
  const units = await getUnitOptions(user, "read");
  const programs = await programOptions();
  const base: Record<string, string | undefined> = { ...sp };
  delete base.page;

  const sortLink = (key: string, label: string) => {
    const active = sort === key;
    const nextDir = active && dir === "asc" ? "desc" : "asc";
    return (
      <Link key={key} href={`/volunteers${qs(base, { sort: key, dir: nextDir, page: null })}`} className={active ? "font-semibold text-brand-700" : "text-slate-600 hover:text-brand-700"}>
        {label}{active ? (dir === "asc" ? " ↑" : " ↓") : ""}
      </Link>
    );
  };

  return (
    <>
      <PageHeader
        title="Volunteers"
        description="Directory of all volunteers in your chapters. Click a name to open the full profile."
        actions={
          <>
            <ExportButton entity="volunteers" />
            {canWrite(user) && <LinkButton href="/volunteers/new">Add volunteer</LinkButton>}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Name, email, phone or ID…" },
          { name: "chapter", label: "Main chapters", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Sub-chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
          { name: "status", label: "Statuses", type: "select", options: VOLUNTEER_STATUSES.map((s) => ({ value: s, label: VOLUNTEER_STATUS_LABELS[s] })) },
          { name: "onboarding", label: "Onboarding", type: "select", options: ONBOARDING_STATUSES.map((s) => ({ value: s, label: ONBOARDING_LABELS[s] })) },
          { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
          { name: "designation", label: "Role / designation", type: "text", placeholder: "Role / designation…" },
          { name: "from", label: "Since ≥", type: "date" },
          { name: "to", label: "Since ≤", type: "date" },
        ]}
      />
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="text-slate-500">Sort by:</span>
        {sortLink("name", "Name")}
        {sortLink("code", "Volunteer ID")}
        {sortLink("chapter", "Chapter")}
        {sortLink("start", "Volunteer since")}
        {sortLink("status", "Status")}
        {sortLink("updated", "Last updated")}
      </div>
      <VolunteerTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} empty="No volunteers match these filters." />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => `/volunteers${qs(base, { page: p })}`} />
    </>
  );
}
