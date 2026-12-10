import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { SupportAreaForm } from "@/components/forms/settings-forms";

export const metadata = { title: "Add support area" };

export default async function NewSupportAreaPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/settings");
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Support areas", href: "/settings?tab=support-areas" }, { label: "Add" }]}
        title="Add support area"
        description="A new option for “Which area would you like to support?” on the volunteer form."
      />
      <SupportAreaForm returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
