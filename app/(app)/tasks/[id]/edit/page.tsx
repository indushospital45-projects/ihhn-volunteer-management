import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTask } from "@/lib/data/tasks";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canManageUnit } from "@/lib/permissions";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { TaskForm } from "@/components/forms/task-forms";

export const metadata = { title: "Edit task" };

export default async function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  const t = await getTask(user, id);
  if (!t) notFound();
  if (!canManageUnit(user, t.chapter_id, t.sub_chapter_id)) redirect(`/tasks/${id}`);
  const units = await getUnitOptions(user, "write");
  const programs = await programOptions();
  const volunteers = await volunteerOptions(user);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Tasks", href: "/tasks" }, { label: t.title, href: `/tasks/${id}` }, { label: "Edit" }]} title="Edit task" />
      <TaskForm
        units={units}
        programs={programs}
        volunteers={volunteers}
        requireSub={user.role === "sub_chapter_lead"}
        initial={{
          id,
          title: t.title,
          description: t.description,
          chapter_id: t.chapter_id,
          sub_chapter_id: t.sub_chapter_id,
          program_id: t.program_id,
          priority: t.priority,
          status: t.status,
          start_date: t.start_date,
          due_date: t.due_date,
          assignee_ids: t.assignee_list.map((a) => a.id),
        }}
      />
    </>
  );
}
