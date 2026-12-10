// Old board member profile link. Board members now live in the affiliation's Members tab (migration 023).
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { assertUuid } from "@/lib/page-helpers";
import { legacyBoardMemberTarget } from "@/lib/data/unit-members";

export default async function OldBoardMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  await requireUser();
  const target = await legacyBoardMemberTarget(id);
  if (!target) notFound();
  redirect(`/chapters/${target.affiliationId}?tab=members`);
}
