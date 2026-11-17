import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSubChapter, getUnitOptions } from "@/lib/data/units";
import { canManageChapter, canManageSubChapter } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { SubChapterForm } from "@/components/forms/org-forms";

export const metadata = { title: "Edit sub-chapter" };

export default async function EditSubChapterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const s = await getSubChapter(user, id);
  if (!s) notFound();
  if (!canManageSubChapter(user, s.chapter_id, id)) redirect(`/sub-chapters/${id}`);
  // Moving to another main chapter needs authority over the parent (checked again by the API).
  const movable = canManageChapter(user, s.chapter_id);
  const chapters = movable ? (await getUnitOptions(user, "write")).chapters : [];
  if (!chapters.some((c) => c.id === s.chapter_id)) chapters.unshift({ id: s.chapter_id, name: s.chapter_name });
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: s.chapter_name, href: `/chapters/${s.chapter_id}` }, { label: s.name, href: `/sub-chapters/${id}` }, { label: "Edit" }]}
        title={`Edit ${s.name}`}
        description={`Sub-chapter of ${s.chapter_name}`}
      />
      <SubChapterForm initial={s} chapters={chapters} fixedChapter={!movable} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
