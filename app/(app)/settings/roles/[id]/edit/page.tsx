import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listRoles } from "@/lib/data/leadership";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { RoleForm } from "@/components/forms/settings-forms";

export const metadata = { title: "Edit management role" };

export default async function EditRolePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/settings");
  const role = (await listRoles(true)).find((r) => r.id === id);
  if (!role) notFound();
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Management roles", href: "/settings?tab=roles" }, { label: role.name }, { label: "Edit" }]} title={`Edit ${role.name}`} />
      <RoleForm initial={role} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
