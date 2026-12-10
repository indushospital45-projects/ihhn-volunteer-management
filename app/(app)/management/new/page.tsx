import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listRoles } from "@/lib/data/leadership";
import { getUnitOptions } from "@/lib/data/units";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canManageUnit, canWrite } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { uuidParam } from "@/lib/page-helpers";
import { EmptyState, PageHeader } from "@/components/ui";
import { AssignManagementForm } from "@/components/forms/leadership-forms";

export const metadata = { title: "Assign management role" };

export default async function NewManagementPage({ searchParams }: { searchParams: Promise<{ chapter?: string; sub?: string; returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canWrite(user)) redirect("/management");
  const units = await getUnitOptions(user, "write");
  const roles = await listRoles();
  const volunteers = await volunteerOptions(user);
  const chapter = uuidParam(sp.chapter);
  const sub = uuidParam(sp.sub);
  // From a chapter page the chapter is pre-selected (a sub-chapter can still be chosen);
  // from a sub-chapter page the unit is locked. Only units the user may manage are accepted.
  const preset = !!chapter && units.chapters.some((c) => c.id === chapter) && (!sub || canManageUnit(user, chapter, sub));
  const fixed = preset && !!sub;
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Management", href: "/management" }, { label: "Assign management role" }]} title="Assign management role" />
      {units.chapters.length === 0 ? (
        <EmptyState title="No affiliation available" description="You are not assigned to any active affiliation or chapter." />
      ) : (
        <AssignManagementForm
          roles={roles}
          volunteers={volunteers}
          units={units}
          initial={preset ? { chapterId: chapter!, subChapterId: fixed ? sub : null } : undefined}
          fixed={fixed}
          returnTo={safeReturnTo(sp.returnTo)}
        />
      )}
    </>
  );
}
