import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canWrite } from "@/lib/permissions";
import { uuidParam } from "@/lib/page-helpers";
import { EmptyState, PageHeader } from "@/components/ui";
import { TaskForm } from "@/components/forms/task-forms";

export const metadata = { title: "New task" };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ chapter?: string; sub?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (!canWrite(user)) redirect("/tasks");
  const units = await getUnitOptions(user, "write");
  const programs = await programOptions();
  const volunteers = await volunteerOptions(user);
  const chapter = uuidParam(sp.chapter);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Tasks", href: "/tasks" }, { label: "New" }]} title="New task" />
      {units.chapters.length === 0 ? (
        <EmptyState title="No affiliation available" description="You are not assigned to any active affiliation or chapter." />
      ) : (
        <TaskForm
          units={units}
          programs={programs}
          volunteers={volunteers}
          requireSub={user.role === "sub_chapter_lead"}
          initial={chapter ? { chapter_id: chapter, sub_chapter_id: uuidParam(sp.sub) } : undefined}
        />
      )}
    </>
  );
}
