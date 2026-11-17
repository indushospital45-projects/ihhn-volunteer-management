import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getChapter } from "@/lib/data/units";
import { canManageChapter } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { uuidParam } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { BoardMemberForm } from "@/components/forms/board-forms";

export const metadata = { title: "Add board member" };

export default async function NewBoardMemberPage({ searchParams }: { searchParams: Promise<{ returnTo?: string; chapter?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const chapterId = uuidParam(sp.chapter);
  if (!chapterId) redirect("/chapters");
  const chapter = await getChapter(user, chapterId);
  if (!chapter) notFound();
  if (!canManageChapter(user, chapterId)) redirect(`/chapters/${chapterId}?tab=board`);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: chapter.name, href: `/chapters/${chapterId}` }, { label: "Board members", href: `/chapters/${chapterId}?tab=board` }, { label: "Add" }]}
        title="Add board member"
        description={chapter.name}
      />
      <BoardMemberForm chapterId={chapterId} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
