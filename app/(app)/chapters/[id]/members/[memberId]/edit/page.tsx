import { requireUser } from "@/lib/auth";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { EditMemberPage } from "@/components/member-pages";

export const metadata = { title: "Edit affiliation member" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string; memberId: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id, memberId } = await params;
  const sp = await searchParams;
  assertUuid(id);
  assertUuid(memberId);
  const user = await requireUser();
  return <EditMemberPage user={user} level="affiliation" unitId={id} memberId={memberId} returnTo={safeReturnTo(sp.returnTo)} />;
}
