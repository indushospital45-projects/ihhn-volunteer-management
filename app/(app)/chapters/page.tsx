import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getUnitOptions, listChapters, listSubChapters } from "@/lib/data/units";
import { canManageReference, isGlobal } from "@/lib/permissions";
import { qs } from "@/lib/page-helpers";
import { EmptyState, PageHeader, ViewToggle } from "@/components/ui";
import { FilterBar } from "@/components/client/filter-bar";
import { EditLink } from "@/components/client/edit-link";
import { ExportButton } from "@/components/client/export-button";
import { ChapterGrid, ChapterList, SubChapterGrid, SubChapterList } from "@/components/unit-views";

export const metadata = { title: "Chapters & Sub-Chapters" };

export default async function ChaptersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const showInactive = sp.inactive === "1";
  const view = sp.view === "list" ? "list" : "grid";
  const q = sp.q?.trim().toLowerCase() || null;
  const chapters = await listChapters(user, { q: sp.q || null, includeInactive: showInactive });
  const allSubs = await listSubChapters(user, { includeInactive: showInactive });
  // A search matches a sub-chapter by its own name/city, or by its main chapter.
  const shownChapterIds = new Set(chapters.map((c) => c.id));
  const subs = q
    ? allSubs.filter((s) => shownChapterIds.has(s.chapter_id) || s.name.toLowerCase().includes(q) || (s.city ?? "").toLowerCase().includes(q))
    : allSubs;
  const writeOpts = await getUnitOptions(user, "write");
  const admin = canManageReference(user);
  const manageableChapters = isGlobal(user) || user.role === "chapter_lead" ? writeOpts.chapters : [];
  const keep = { q: sp.q, inactive: sp.inactive };
  const Chapters = view === "list" ? ChapterList : ChapterGrid;
  const Subs = view === "list" ? SubChapterList : SubChapterGrid;

  return (
    <>
      <PageHeader
        title="Chapters & Sub-Chapters"
        description="Main chapter → sub-chapter. Open a chapter or sub-chapter for its team, leadership, programs and tasks."
        actions={
          <>
            <Link href={`/chapters${qs({ ...keep, view: sp.view, inactive: showInactive ? undefined : "1" })}`} className="text-sm font-medium text-brand-700 hover:underline">
              {showInactive ? "Hide inactive" : "Show inactive"}
            </Link>
            <ExportButton entity="chapters" label="Export chapters" />
            <ExportButton entity="sub-chapters" label="Export sub-chapters" />
            {manageableChapters.length > 0 && <EditLink href="/sub-chapters/new" create label="Add sub-chapter" size="md" variant="secondary" />}
            {admin && <EditLink href="/chapters/new" create label="Add main chapter" size="md" />}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Search chapter, sub-chapter or city…" }
        ]}
      />
      {chapters.length === 0 && subs.length === 0 ? (
        <EmptyState title="No chapters found" description="Try clearing the filters." />
      ) : (
        <div className="space-y-14">
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Main chapters <span className="ml-1 text-sm font-medium text-slate-400">{chapters.length}</span>
              </h2>
              <ViewToggle view={view} gridHref={`/chapters${qs(keep)}`} listHref={`/chapters${qs(keep, { view: "list" })}`} />
            </div>
            <Chapters user={user} rows={chapters} />
          </section>
          <section>
            <h2 className="mb-5 font-display text-lg font-semibold text-slate-900">
              Sub-chapters <span className="ml-1 text-sm font-medium text-slate-400">{subs.length}</span>
            </h2>
            <Subs user={user} rows={subs} />
          </section>
        </div>
      )}
    </>
  );
}
