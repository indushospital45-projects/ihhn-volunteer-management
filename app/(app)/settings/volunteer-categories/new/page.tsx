import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { VolunteerCategoryForm } from "@/components/forms/volunteer-category-form";

export const metadata = { title: "Add volunteer category" };

export default async function NewVolunteerCategoryPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/settings");
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Volunteer categories", href: "/settings?tab=volunteer-categories" }, { label: "Add" }]}
        title="Add volunteer category"
        description="A new choice in the Volunteer Categories section of the volunteer form."
      />
      <VolunteerCategoryForm returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
