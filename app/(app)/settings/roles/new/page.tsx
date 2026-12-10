import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { RoleForm } from "@/components/forms/settings-forms";

export const metadata = { title: "Add management role" };

export default async function NewRolePage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/settings");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Management roles", href: "/settings?tab=roles" }, { label: "Add role" }]} title="Add management role" />
      <RoleForm returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
