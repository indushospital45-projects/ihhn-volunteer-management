import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listChapters } from "@/lib/data/units";
import { canManageReference } from "@/lib/permissions";
import { qs } from "@/lib/page-helpers";
import { EmptyState, PageHeader, ViewToggle } from "@/components/ui";
import { FilterBar } from "@/components/client/filter-bar";
import { EditLink } from "@/components/client/edit-link";
import { ExportButton } from "@/components/client/export-button";
import { ChapterGrid, ChapterList } from "@/components/unit-views";

export const metadata = { title: "Affiliations" };

/** Affiliations (table chapters). Their chapters are on the Chapters page and on each affiliation's Chapters tab. */
export default async function AffiliationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const showInactive = sp.inactive === "1";
  const view = sp.view === "list" ? "list" : "grid";
  const rows = await listChapters(user, { q: sp.q || null, includeInactive: showInactive });
  const admin = canManageReference(user);
  const keep = { q: sp.q, inactive: sp.inactive };
  const Rows = view === "list" ? ChapterList : ChapterGrid;

  return (
    <>
      <PageHeader
        title="Affiliations"
        description="Each affiliation groups its chapters. Open an affiliation for its board, chapters, management, volunteers, programs and tasks."
        actions={
          <>
            <Link href={`/chapters${qs({ ...keep, view: sp.view, inactive: showInactive ? undefined : "1" })}`} className="text-sm font-medium text-brand-700 hover:underline">
              {showInactive ? "Hide inactive" : "Show inactive"}
            </Link>
            <ExportButton entity="chapters" label="Export affiliations" />
            {admin && <EditLink href="/chapters/new" create label="Add affiliation" size="md" />}
          </>
        }
      />
      <FilterBar fields={[{ name: "q", label: "Search", type: "text", placeholder: "Search affiliations (or one of their chapters)…" }]} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {rows.length} affiliation{rows.length === 1 ? "" : "s"} ·{" "}
          <Link href="/sub-chapters" className="font-medium text-brand-700 hover:underline">See all chapters</Link>
        </p>
        <ViewToggle view={view} gridHref={`/chapters${qs(keep)}`} listHref={`/chapters${qs(keep, { view: "list" })}`} />
      </div>
      {rows.length === 0 ? <EmptyState title="No affiliations found" description="Try clearing the search." /> : <Rows user={user} rows={rows} />}
    </>
  );
}
