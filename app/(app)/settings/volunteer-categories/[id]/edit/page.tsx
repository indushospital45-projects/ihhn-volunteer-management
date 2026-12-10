import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getVolunteerCategory } from "@/lib/data/volunteer-categories";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, PageHeader } from "@/components/ui";
import { VolunteerCategoryForm } from "@/components/forms/volunteer-category-form";

export const metadata = { title: "Edit volunteer category" };

export default async function EditVolunteerCategoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/settings");
  const c = await getVolunteerCategory(id);
  if (!c) notFound();
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Volunteer categories", href: "/settings?tab=volunteer-categories" }, { label: c.name }, { label: "Edit" }]}
        title={<span className="flex items-center gap-2">Edit {c.name} {!c.is_active && <Badge>Deactivated</Badge>}</span>}
        description="Changes apply to every volunteer in this category."
      />
      <VolunteerCategoryForm initial={c} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
