import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canManagePlans } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { WorkAreaForm } from "@/components/forms/settings-forms";

export const metadata = { title: "Add work area" };

export default async function NewWorkAreaPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManagePlans(user)) redirect("/settings");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Work areas", href: "/settings?tab=work-areas" }, { label: "Add" }]} title="Add work area" />
      <WorkAreaForm returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
