import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getTask, listTaskUpdates } from "@/lib/data/tasks";
import { canManageUnit, isGlobal } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Card, DetailList, LinkButton, PageHeader, StatusBadge } from "@/components/ui";
import { TaskCommentActions, TaskCommentForm, TaskQuickUpdate } from "@/components/forms/task-forms";
import { TaskDeleteButton } from "@/components/tables";

const KIND_LABEL: Record<string, string> = { created: "Created", edited: "Edited", comment: "Update", status: "Status", assignment: "Assignment", progress: "Progress" };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  const t = await getTask(user, id);
  if (!t) notFound();
  const manage = canManageUnit(user, t.chapter_id, t.sub_chapter_id);
  const updates = await listTaskUpdates(id);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Tasks", href: "/tasks" }, { label: t.title }]}
        title={t.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={t.status} />
            <StatusBadge status={t.priority} />
            {t.is_overdue && <StatusBadge status="overdue" />}
          </span>
        }
        actions={
          manage && (
            <>
              <LinkButton href={`/tasks/${id}/edit`}>Edit / reassign</LinkButton>
              <TaskDeleteButton id={id} title={t.title} status={t.status} redirectTo="/tasks" size="md" />
            </>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Details">
            <DetailList
              items={[
                { label: "Main chapter", value: <Link href={`/chapters/${t.chapter_id}`} className="text-brand-700 hover:underline">{t.chapter_name}</Link> },
                { label: "Sub-chapter", value: t.sub_chapter_id ? <Link href={`/sub-chapters/${t.sub_chapter_id}`} className="text-brand-700 hover:underline">{t.sub_chapter_name}</Link> : "Main chapter level" },
                { label: "Related program", value: t.program_id ? <Link href={`/programs/${t.program_id}`} className="text-brand-700 hover:underline">{t.program_name}</Link> : "—" },
                {
                  label: "Assigned to",
                  value: t.assignee_list.length ? (
                    <span className="flex flex-wrap gap-x-2">
                      {t.assignee_list.map((a) => <Link key={a.id} href={`/volunteers/${a.id}`} className="text-brand-700 hover:underline">{a.full_name}</Link>)}
                    </span>
                  ) : (
                    <span className="text-orange-700">Unassigned</span>
                  ),
                },
                { label: "Assigned by", value: t.assigned_by_name ?? "—" },
                { label: "Start date", value: formatDate(t.start_date) },
                { label: "Due date", value: <span className={t.is_overdue ? "font-medium text-red-600" : undefined}>{formatDate(t.due_date)}</span> },
                { label: "Completed", value: t.completed_at ? formatDateTime(t.completed_at) : "—" },
                { label: "Progress", value: `${t.progress}%` },
                { label: "Created", value: `${formatDateTime(t.created_at)}${t.created_by_name ? ` by ${t.created_by_name}` : ""}` },
                { label: "Last updated", value: formatDateTime(t.updated_at) },
              ]}
            />
            {t.description && <p className="mt-4 whitespace-pre-wrap border-t border-slate-100 pt-4 text-sm text-slate-700">{t.description}</p>}
          </Card>
          <Card title="Progress updates & history">
            {manage && <div className="mb-4"><TaskCommentForm id={id} /></div>}
            <ol className="space-y-3">
              {updates.map((u) => (
                <li key={u.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">{KIND_LABEL[u.kind] ?? u.kind}</span>
                    <span>{formatDateTime(u.created_at)}</span>
                    {u.user_name && <span>· {u.user_name}</span>}
                    {manage && u.kind === "comment" && u.body && (u.user_id === user.id || isGlobal(user)) && <TaskCommentActions id={u.id} body={u.body} />}
                  </div>
                  {u.body && <p className="mt-1 whitespace-pre-wrap text-slate-800">{u.body}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <div>
          {manage ? (
            <Card title="Update status"><TaskQuickUpdate id={id} status={t.status} progress={t.progress} /></Card>
          ) : (
            <Card title="Status"><p className="text-sm text-slate-600">You have read-only access to this task.</p></Card>
          )}
        </div>
      </div>
    </>
  );
}
