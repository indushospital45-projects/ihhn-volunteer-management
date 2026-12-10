import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getWorkArea } from "@/lib/data/work-areas";
import { canManagePlans } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, PageHeader } from "@/components/ui";
import { WorkAreaForm } from "@/components/forms/settings-forms";

export const metadata = { title: "Edit work area" };

export default async function EditWorkAreaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  if (!canManagePlans(user)) redirect("/settings");
  const w = await getWorkArea(id);
  if (!w) notFound();
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Work areas", href: "/settings?tab=work-areas" }, { label: w.name }, { label: "Edit" }]}
        title={<span className="flex items-center gap-2">Edit {w.name} {!w.is_active && <Badge>Deactivated</Badge>}</span>}
        description="Renaming updates the name everywhere it is used."
      />
      <WorkAreaForm initial={w} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
