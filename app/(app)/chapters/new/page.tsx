import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ChapterForm } from "@/components/forms/org-forms";

export const metadata = { title: "Add affiliation" };

export default async function NewChapterPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/chapters");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Affiliations", href: "/chapters" }, { label: "Add affiliation" }]} title="Add affiliation" />
      <ChapterForm returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
