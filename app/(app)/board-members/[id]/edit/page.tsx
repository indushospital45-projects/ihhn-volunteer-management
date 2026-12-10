// Old "Edit board member" link. Board members now live in the affiliation's Members tab (migration 023), so this
// opens the edit page of the membership made from the old record (that page checks permissions itself).
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { assertUuid } from "@/lib/page-helpers";
import { legacyBoardMemberTarget } from "@/lib/data/unit-members";

export default async function OldEditBoardMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  await requireUser();
  const target = await legacyBoardMemberTarget(id);
  if (!target) notFound();
  redirect(
    target.memberId
      ? `/chapters/${target.affiliationId}/members/${target.memberId}/edit`
      : `/chapters/${target.affiliationId}?tab=members`,
  );
}
