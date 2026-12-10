import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSupportArea } from "@/lib/data/support-areas";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, PageHeader } from "@/components/ui";
import { SupportAreaForm } from "@/components/forms/settings-forms";

export const metadata = { title: "Edit support area" };

export default async function EditSupportAreaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/settings");
  const a = await getSupportArea(id);
  if (!a) notFound();
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Support areas", href: "/settings?tab=support-areas" }, { label: a.name }, { label: "Edit" }]}
        title={<span className="flex items-center gap-2">Edit {a.name} {!a.is_active && <Badge>Deactivated</Badge>}</span>}
        description="Renaming updates the name on every volunteer who chose this option."
      />
      <SupportAreaForm initial={a} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
