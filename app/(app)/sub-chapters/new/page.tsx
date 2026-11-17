import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getUnitOptions } from "@/lib/data/units";
import { isGlobal } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { uuidParam } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { SubChapterForm } from "@/components/forms/org-forms";

export const metadata = { title: "Add sub-chapter" };

export default async function NewSubChapterPage({ searchParams }: { searchParams: Promise<{ returnTo?: string; chapter?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  // Same rule as the API: administrators, or the lead of the parent chapter.
  const chapters = isGlobal(user) || user.role === "chapter_lead" ? (await getUnitOptions(user, "write")).chapters : [];
  if (!chapters.length) redirect("/chapters");
  const chapterId = uuidParam(sp.chapter);
  const parent = chapters.find((c) => c.id === chapterId);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, ...(parent ? [{ label: parent.name, href: `/chapters/${parent.id}?tab=sub-chapters` }] : []), { label: "Add sub-chapter" }]}
        title="Add sub-chapter"
        description={parent ? `Under ${parent.name}` : undefined}
      />
      <SubChapterForm chapters={chapters} initial={parent ? { chapter_id: parent.id } : undefined} fixedChapter={!!parent} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
