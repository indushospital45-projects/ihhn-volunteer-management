import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getBoardMember } from "@/lib/data/board";
import { canManageChapter } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { BoardMemberForm } from "@/components/forms/board-forms";

export const metadata = { title: "Edit board member" };

export default async function EditBoardMemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const m = await getBoardMember(user, id);
  if (!m) notFound();
  if (!canManageChapter(user, m.chapter_id)) redirect(`/board-members/${id}`);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: m.chapter_name, href: `/chapters/${m.chapter_id}` }, { label: "Board members", href: `/chapters/${m.chapter_id}?tab=board` }, { label: m.full_name, href: `/board-members/${id}` }, { label: "Edit" }]}
        title={`Edit ${m.full_name}`}
        description={`${m.position} · ${m.chapter_name}`}
      />
      <BoardMemberForm chapterId={m.chapter_id} initial={m} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
