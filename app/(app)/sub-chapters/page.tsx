import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { chapterPlaceOptions, getUnitOptions, listSubChapters } from "@/lib/data/units";
import { isGlobal } from "@/lib/permissions";
import { qs, strParam, uuidParam } from "@/lib/page-helpers";
import { EmptyState, PageHeader, ViewToggle } from "@/components/ui";
import { FilterBar } from "@/components/client/filter-bar";
import { EditLink } from "@/components/client/edit-link";
import { ExportButton } from "@/components/client/export-button";
import { SubChapterGrid, SubChapterList } from "@/components/unit-views";

export const metadata = { title: "Chapters" };

/** All chapters (table sub_chapters) the user can see, with an Affiliation filter and search. */
export default async function ChaptersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const showInactive = sp.inactive === "1";
  const view = sp.view === "list" ? "list" : "grid";
  const affiliation = uuidParam(sp.chapter);
  const country = strParam(sp.country);
  const region = strParam(sp.region);
  const q = sp.q?.trim().toLowerCase() || null;
  const all = await listSubChapters(user, { chapterId: affiliation, includeInactive: showInactive, country, region });
  // search: chapter name, city, region, country or its affiliation's name
  const rows = q ? all.filter((s) => [s.name, s.city, s.region, s.country, s.chapter_name].some((x) => (x ?? "").toLowerCase().includes(q))) : all;
  const units = await getUnitOptions(user, "read");
  const places = await chapterPlaceOptions(user);
  const writeOpts = await getUnitOptions(user, "write");
  // adding a chapter needs authority over an affiliation (administrators, Affiliation Leads)
  const canAdd = (isGlobal(user) || user.role === "chapter_lead") && writeOpts.chapters.length > 0;
  const keep = { q: sp.q, inactive: sp.inactive, chapter: sp.chapter, country: sp.country, region: sp.region };
  const Rows = view === "list" ? SubChapterList : SubChapterGrid;

  return (
    <>
      <PageHeader
        title="Chapters"
        description="Every chapter you can see. Open a chapter for its members, management, team, events, programs and tasks."
        actions={
          <>
            <Link href={`/sub-chapters${qs({ ...keep, view: sp.view, inactive: showInactive ? undefined : "1" })}`} className="text-sm font-medium text-brand-700 hover:underline">
              {showInactive ? "Hide inactive" : "Show inactive"}
            </Link>
            <ExportButton entity="sub-chapters" label="Export chapters" />
            <ExportButton entity="chapter-members" label="Export members" />
            {canAdd && <EditLink href={`/sub-chapters/new${affiliation ? `?chapter=${affiliation}` : ""}`} create label="Add chapter" size="md" />}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Search chapter, city, region or affiliation…" },
          { name: "chapter", label: "Affiliations", type: "select", options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "country", label: "Countries", type: "select", options: places.countries.map((c) => ({ value: c, label: c })) },
          { name: "region", label: "Regions", type: "select", options: places.regions.map((r) => ({ value: r, label: r })) },
        ]}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {rows.length} chapter{rows.length === 1 ? "" : "s"} ·{" "}
          <Link href="/chapters" className="font-medium text-brand-700 hover:underline">See affiliations</Link>
        </p>
        <ViewToggle view={view} gridHref={`/sub-chapters${qs(keep)}`} listHref={`/sub-chapters${qs(keep, { view: "list" })}`} />
      </div>
      {rows.length === 0 ? <EmptyState title="No chapters found" description="Try clearing the filters." /> : <Rows user={user} rows={rows} />}
    </>
  );
}
