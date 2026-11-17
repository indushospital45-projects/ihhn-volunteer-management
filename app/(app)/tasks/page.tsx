import { requireUser } from "@/lib/auth";
import { listTasks } from "@/lib/data/tasks";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { volunteerOptions } from "@/lib/data/volunteers";
import { canWrite, canManageUnit } from "@/lib/permissions";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/constants";
import { dateParam, enumParam, qs, strParam, uuidParam } from "@/lib/page-helpers";
import { LinkButton, PageHeader, Pagination } from "@/components/ui";
import { TaskTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import Link from "next/link";

export const metadata = { title: "Tasks & Activities" };

const STATUS_FILTERS = ["open", "overdue", "unassigned", ...TASK_STATUSES] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const filters = {
    q: strParam(sp.q),
    chapterId: uuidParam(sp.chapter),
    subChapterId: uuidParam(sp.sub),
    assigneeId: uuidParam(sp.assignee),
    priority: enumParam(sp.priority, TASK_PRIORITIES),
    status: enumParam(sp.status, STATUS_FILTERS),
    programId: uuidParam(sp.program),
    dueFrom: dateParam(sp.from),
    dueTo: dateParam(sp.to),
  };
  const sort = enumParam(sp.sort, ["due", "priority", "updated", "title"] as const) ?? "due";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listTasks(user, filters, { sort, page, pageSize: 25 });
  const units = await getUnitOptions(user, "read");
  const programs = await programOptions();
  const people = await volunteerOptions(user, { activeOnly: false });
  const base: Record<string, string | undefined> = { ...sp };
  delete base.page;
  return (
    <>
      <PageHeader
        title="Tasks & Activities"
        description="Create, assign and track work for chapters and sub-chapters."
        actions={
          <>
            <ExportButton entity="tasks" />
            {canWrite(user) && <LinkButton href="/tasks/new">New task</LinkButton>}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Task title or description…" },
          {
            name: "status",
            label: "Statuses",
            type: "select",
            options: [
              { value: "open", label: "Open (not done)" },
              { value: "overdue", label: "Overdue" },
              { value: "unassigned", label: "Unassigned (open)" },
              ...TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] })),
            ],
          },
          { name: "priority", label: "Priorities", type: "select", options: TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] })) },
          { name: "chapter", label: "Main chapters", type: "select", resets: ["sub", "assignee"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Sub-chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
          { name: "assignee", label: "Assignees", type: "select", dependsOn: "chapter", options: people.map((p) => ({ value: p.id, label: `${p.full_name} (${p.unit})`, parent: p.chapter_id })) },
          { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
          { name: "from", label: "Due ≥", type: "date" },
          { name: "to", label: "Due ≤", type: "date" },
        ]}
      />
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="text-slate-500">Sort by:</span>
        {(["due", "priority", "updated", "title"] as const).map((k) => (
          <Link key={k} href={`/tasks${qs(base, { sort: k })}`} className={sort === k ? "font-semibold text-brand-700" : "text-slate-600 hover:text-brand-700"}>
            {{ due: "Due date", priority: "Priority", updated: "Last updated", title: "Title" }[k]}
          </Link>
        ))}
      </div>
      <TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} empty="No tasks match these filters." />
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => `/tasks${qs(base, { page: p })}`} />
    </>
  );
}
