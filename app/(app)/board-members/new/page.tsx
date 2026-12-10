// Old "Add board member" link. Board members are now added from the affiliation's Members tab.
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { uuidParam } from "@/lib/page-helpers";

export default async function OldNewBoardMemberPage({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const sp = await searchParams;
  await requireUser();
  const affiliationId = uuidParam(sp.chapter);
  redirect(affiliationId ? `/chapters/${affiliationId}/members/new?type=board` : "/chapters");
}
