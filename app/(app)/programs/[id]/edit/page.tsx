import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram } from "@/lib/data/programs";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canManageReference } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { ProgramForm } from "@/components/forms/program-forms";

export const metadata = { title: "Edit program" };

export default async function EditProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  if (!canManageReference(user)) redirect(`/programs/${id}`);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name, href: `/programs/${id}` }, { label: "Edit" }]} title={`Edit ${p.name}`} />
      <ProgramForm initial={{ ...p, id }} coordinators={await volunteerOptions(user)} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
