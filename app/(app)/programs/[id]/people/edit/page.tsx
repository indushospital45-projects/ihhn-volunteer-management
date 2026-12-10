import { redirect } from "next/navigation";
import { assertUuid } from "@/lib/page-helpers";

/** "Tagged people" became "Team & work areas": old links go to the team page. */
export default async function EditProgramPeoplePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  redirect(`/programs/${id}/team/edit`);
}
