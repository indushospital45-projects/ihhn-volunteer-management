"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { api } from "@/components/client/api";
import { DeleteButton } from "@/components/client/action-button";
import { Pencil } from "lucide-react";
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS } from "@/lib/constants";
import { UnitFields, type UnitOptionsProps } from "./unit-fields";
import type { VolunteerOption } from "./leadership-forms";

export interface TaskInitial {
  id?: string;
  title: string;
  description: string | null;
  chapter_id: string;
  sub_chapter_id: string | null;
  program_id: string | null;
  priority: string;
  status: string;
  start_date: string | null;
  due_date: string | null;
  assignee_ids: string[];
}

export function TaskForm({
  initial,
  units,
  programs,
  volunteers,
  requireSub,
}: {
  initial?: Partial<TaskInitial>;
  units: UnitOptionsProps;
  programs: { id: string; name: string }[];
  volunteers: VolunteerOption[];
  requireSub?: boolean;
}) {
  const edit = !!initial?.id;
  const router = useRouter();
  const toast = useToast();
  const f = useForm({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    chapter_id: initial?.chapter_id ?? (units.chapters.length === 1 ? units.chapters[0].id : ""),
    sub_chapter_id: initial?.sub_chapter_id ?? (requireSub && units.subChapters.length === 1 ? units.subChapters[0].id : ""),
    program_id: initial?.program_id ?? "",
    priority: initial?.priority ?? "medium",
    status: initial?.status ?? "todo",
    start_date: initial?.start_date ?? "",
    due_date: initial?.due_date ?? "",
  });
  const [assignees, setAssignees] = useState<string[]>(initial?.assignee_ids ?? []);
  const eligible = volunteers.filter((v) => v.chapter_id === f.values.chapter_id && (!f.values.sub_chapter_id || v.sub_chapter_id === f.values.sub_chapter_id));

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    const valid = assignees.filter((a) => eligible.some((v) => v.id === a));
    const res = await f.submit<{ id: string }>(edit ? `/api/tasks/${initial!.id}` : "/api/tasks", edit ? "PATCH" : "POST", { ...f.values, assignee_ids: valid });
    if (!res.ok) return window.scrollTo({ top: 0, behavior: "smooth" });
    toast(edit ? "Task updated" : "Task created");
    router.push(`/tasks/${edit ? initial!.id : res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      <FormError message={f.formError} />
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Title" required error={f.errors.title} className="sm:col-span-2"><Input {...f.bind("title")} /></Field>
          <Field label="Description" error={f.errors.description} className="sm:col-span-2"><Textarea rows={4} {...f.bind("description")} /></Field>
          <UnitFields
            options={units}
            chapterId={f.values.chapter_id}
            subChapterId={f.values.sub_chapter_id}
            errors={f.errors}
            subRequired={requireSub}
            onChange={(c, s) => f.setValues((v) => ({ ...v, chapter_id: c, sub_chapter_id: s }))}
          />
          <Field label="Related program" error={f.errors.program_id}>
            <Select {...f.bind("program_id")}>
              <option value="">None</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority" error={f.errors.priority}>
              <Select {...f.bind("priority")}>
                {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{TASK_PRIORITY_LABELS[p]}</option>)}
              </Select>
            </Field>
            <Field label="Status" error={f.errors.status}>
              <Select {...f.bind("status")}>
                {TASK_STATUSES.map((s) => <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
          <Field label="Due date" error={f.errors.due_date}><Input type="date" min={f.values.start_date || undefined} {...f.bind("due_date")} /></Field>
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-1 text-sm font-semibold text-slate-700">Assigned volunteers</h2>
        <p className="mb-3 text-xs text-slate-500">Only active members of the selected unit are listed.{f.errors.assignee_ids && <span className="ml-1 font-medium text-red-600">{f.errors.assignee_ids}</span>}</p>
        {!f.values.chapter_id ? (
          <p className="text-sm text-slate-500">Select a main chapter first.</p>
        ) : eligible.length === 0 ? (
          <p className="text-sm text-slate-500">No volunteers in this unit yet. You can save the task unassigned.</p>
        ) : (
          <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
            {eligible.map((v) => (
              <label key={v.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                  checked={assignees.includes(v.id)}
                  onChange={(e) => setAssignees((ids) => (e.target.checked ? [...ids, v.id] : ids.filter((x) => x !== v.id)))}
                />
                {v.full_name} <span className="text-xs text-slate-400">{v.volunteer_code}</span>
              </label>
            ))}
          </div>
        )}
      </section>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" loading={f.busy}>{edit ? "Save changes" : "Create task"}</Button>
      </div>
    </form>
  );
}

export function TaskQuickUpdate({ id, status, progress }: { id: string; status: string; progress: number }) {
  const [s, setS] = useState(status);
  const [p, setP] = useState(progress);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function save() {
    setBusy(true);
    const res = await api(`/api/tasks/${id}`, "PATCH", { status: s, progress: p });
    setBusy(false);
    if (!res.ok) return toast(res.error, "error");
    toast("Task updated");
    router.refresh();
  }
  const changed = s !== status || p !== progress;
  return (
    <div className="space-y-3">
      <Field label="Status">
        <Select value={s} onChange={(e) => { setS(e.target.value); if (e.target.value === "completed") setP(100); }}>
          {TASK_STATUSES.map((x) => <option key={x} value={x}>{TASK_STATUS_LABELS[x]}</option>)}
        </Select>
      </Field>
      <Field label={`Progress: ${p}%`}>
        <input type="range" min={0} max={100} step={5} value={p} onChange={(e) => setP(Number(e.target.value))} className="w-full accent-brand-600" />
      </Field>
      <Button onClick={save} loading={busy} disabled={!changed} className="w-full">Update</Button>
    </div>
  );
}

export function TaskCommentForm({ id }: { id: string }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    const res = await api(`/api/tasks/${id}/updates`, "POST", { body });
    setBusy(false);
    if (!res.ok) return toast(res.error, "error");
    setBody("");
    router.refresh();
  }
  return (
    <form onSubmit={save} className="space-y-2">
      <Textarea rows={2} placeholder="Add a progress update or comment…" value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex justify-end">
        <Button type="submit" loading={busy} disabled={!body.trim()}>Post update</Button>
      </div>
    </form>
  );
}

/** Edit / delete a written progress update (shown only to its author or an administrator). */
export function TaskCommentActions({ id, body }: { id: string; body: string }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(body);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  async function save() {
    if (!text.trim()) return;
    setBusy(true);
    const res = await api(`/api/task-updates/${id}`, "PATCH", { body: text });
    setBusy(false);
    if (!res.ok) return toast(res.error, "error");
    toast("Update edited");
    setEditing(false);
    router.refresh();
  }
  if (editing) {
    return (
      <div className="mt-2 w-full space-y-2">
        <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit update" />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setText(body); setEditing(false); }}>Cancel</Button>
          <Button size="sm" loading={busy} disabled={!text.trim()} onClick={save}>Save</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="ml-auto flex gap-1">
      <Button variant="ghost" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
      <DeleteButton url={`/api/task-updates/${id}`} what="update" name={body.length > 60 ? body.slice(0, 60) + "…" : body} iconOnly />
    </div>
  );
}
