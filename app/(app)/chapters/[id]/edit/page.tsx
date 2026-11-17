import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getChapter } from "@/lib/data/units";
import { canManageChapter } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { ChapterForm } from "@/components/forms/org-forms";

export const metadata = { title: "Edit main chapter" };

export default async function EditChapterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const c = await getChapter(user, id);
  if (!c) notFound();
  if (!canManageChapter(user, id)) redirect(`/chapters/${id}`);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: c.name, href: `/chapters/${id}` }, { label: "Edit" }]} title={`Edit ${c.name}`} description="Main chapter" />
      <ChapterForm initial={c} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
