import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { assignmentOptions } from "@/lib/data/program-assignments";
import { listWorkAreas } from "@/lib/data/work-areas";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { ProgramForm } from "@/components/forms/program-forms";

export const metadata = { title: "New program" };

export default async function NewProgramPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canManageReference(user)) redirect("/programs");
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: "New program" }]} title="New program" />
      <ProgramForm
        team={{ options: await assignmentOptions(user), initial: [], readOnly: [], hiddenByArea: {}, labels: {} }}
        workAreas={await listWorkAreas(false)}
        returnTo={safeReturnTo(sp.returnTo)}
      />
    </>
  );
}
