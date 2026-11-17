import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getUnitOptions } from "@/lib/data/units";
import { canManageUsers } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { UserForm } from "@/components/forms/user-forms";

export const metadata = { title: "Add user" };

export default async function NewUserPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManageUsers(user)) redirect("/dashboard");
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "User Management", href: "/users" }, { label: "Add user" }]}
        title="Add user"
        description="The new user receives a temporary password and must change it at first sign-in."
      />
      <UserForm units={await getUnitOptions(user, "read")} canCreateSuper={user.role === "super_admin"} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
