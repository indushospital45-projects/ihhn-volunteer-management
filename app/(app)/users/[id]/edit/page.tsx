import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listUsers } from "@/lib/data/users";
import { getUnitOptions } from "@/lib/data/units";
import { canManageUsers } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { UserForm } from "@/components/forms/user-forms";

export const metadata = { title: "Edit user" };

export default async function EditUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  if (!canManageUsers(user)) redirect("/dashboard");
  const target = (await listUsers()).find((u) => u.id === id);
  if (!target) notFound();
  // Same rule as the API: only a Super Admin may change a Super Admin account.
  if (target.role === "super_admin" && user.role !== "super_admin") redirect("/users");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "User Management", href: "/users" }, { label: target.name }, { label: "Edit" }]} title={`Edit ${target.name}`} description={target.email} />
      <UserForm initial={target} units={await getUnitOptions(user, "read")} canCreateSuper={user.role === "super_admin"} isSelf={target.id === user.id} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
