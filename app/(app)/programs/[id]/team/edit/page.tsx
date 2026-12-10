import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram } from "@/lib/data/programs";
import { planAccess } from "@/lib/data/program-plans";
import { assignmentOptions, teamEditorProps } from "@/lib/data/program-assignments";
import { programWorkAreas } from "@/lib/data/work-areas";
import { canManageReference, canWrite } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { ProgramTeamForm } from "@/components/forms/program-forms";

export const metadata = { title: "Team & work areas" };

/** "Team & work areas": administrators assign anyone; leads assign volunteers of their own Affiliation / Chapter. */
export default async function EditProgramTeamPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  const access = await planAccess(user, id);
  if (!canWrite(user) || !access.tag || p.is_archived) redirect(`/programs/${id}?tab=team`);
  const areas = await programWorkAreas(id);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name, href: `/programs/${id}` }, { label: "Team", href: `/programs/${id}?tab=team` }, { label: "Edit" }]}
        title={`${p.name} – team & work areas`}
        description={
          canManageReference(user)
            ? "Assign volunteers to each of the program's work areas."
            : "Assign volunteers of your own affiliation or chapter to the program's work areas. Others are shown read-only."
        }
      />
      {areas.length === 0 ? (
        <EmptyState
          title="This program has no work areas yet"
          description={canManageReference(user) ? "Select the program's work areas first, then assign volunteers to them." : "An administrator selects the program's work areas first."}
          action={canManageReference(user) && <LinkButton href={`/programs/${id}/edit`}>Edit program</LinkButton>}
        />
      ) : (
        <ProgramTeamForm
          programId={id}
          areas={areas}
          team={{ options: await assignmentOptions(user), ...(await teamEditorProps(user, id)) }}
          returnTo={safeReturnTo(sp.returnTo)}
        />
      )}
    </>
  );
}
