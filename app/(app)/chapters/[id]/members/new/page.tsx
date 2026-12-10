import { requireUser } from "@/lib/auth";
import { MEMBER_TYPES } from "@/lib/constants";
import { safeReturnTo } from "@/lib/format";
import { assertUuid, enumParam } from "@/lib/page-helpers";
import { NewMemberPage } from "@/components/member-pages";

export const metadata = { title: "Add affiliation member" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string; returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  return <NewMemberPage user={user} level="affiliation" unitId={id} type={enumParam(sp.type, MEMBER_TYPES) ?? "board"} returnTo={safeReturnTo(sp.returnTo)} />;
}
