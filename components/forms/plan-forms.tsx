"use client";
import { Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { FormPage, FormSection, useAfterSave } from "@/components/client/form-page";
import { useForm } from "@/components/client/use-form";
import { durationLabel, monthEnd, monthLabel, planMonthStart, planTitle, PLAN_ACTIVITY_STATUSES, PLAN_ACTIVITY_STATUS_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { TagPicker, type ReadOnlyTag, type TagPickerOptions, type TagValue } from "./tag-picker";

type WorkArea = { id: string; name: string; is_active: boolean };

/** Volunteers assigned to a work area of the program ("Team & work areas"), suggested on its activities. */
export type AreaTeams = Record<string, { id: string; name: string; unit: string; is_area_lead: boolean }[]>;

/**
 * Create the program plan or change its start month / notes (administrators). The plan has one month per
 * month of the program's duration; when the program has a start date, the plan starts in that month.
 */
export function PlanSetupForm({
  programId,
  durationMonths,
  programStartDate,
  initial,
  returnTo,
}: {
  programId: string;
  durationMonths: number;
  /** when set, the start month is fixed to this date's month */
  programStartDate: string | null;
  initial?: { start_month: string; notes: string | null; activities: number };
  returnTo: string | null;
}) {
  const edit = !!initial;
  const done = useAfterSave();
  const now = new Date();
  const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const locked = programStartDate ? programStartDate.slice(0, 7) : null;
  const f = useForm({ start_month: locked ?? (initial ? initial.start_month.slice(0, 7) : defaultMonth), notes: initial?.notes ?? "" });
  const start = /^\d{4}-\d{2}$/.test(f.values.start_month) ? `${f.values.start_month}-01` : null;
  async function save() {
    const res = await f.submit(`/api/programs/${programId}/plan`, "PUT");
    if (!res.ok) return;
    done(edit ? "Program plan updated" : "Program plan created", returnTo, `/programs/${programId}?tab=plan`);
  }
  return (
    <FormPage cancelHref={returnTo ?? `/programs/${programId}?tab=plan`} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create plan"}>
      <FormError message={f.formError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="Start month (month 1)"
          required
          error={f.errors.start_month}
          hint={
            start
              ? `${planTitle(durationMonths)}: ${monthLabel(start)} – ${monthLabel(planMonthStart(start, durationMonths))}${locked ? ` · follows the program start date (${formatDate(programStartDate)})` : ""}`
              : "Choose a month"
          }
        >
          <Input type="month" {...f.bind("start_month")} readOnly={!!locked} disabled={!!locked} />
        </Field>
      </div>
      <p className="text-xs text-slate-500">
        The plan has {durationLabel(durationMonths)}, the program's duration.{" "}
        {locked ? "To change the start month or the number of months, edit the program's start date or duration." : "Set a start date on the program to start the plan in that month."}
      </p>
      {edit && initial!.activities > 0 && !locked && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          Changing the start month keeps every activity in its plan month and moves its due date by the same number of months.
        </p>
      )}
      <Field label="Notes" error={f.errors.notes}><Textarea rows={4} {...f.bind("notes")} /></Field>
    </FormPage>
  );
}

export interface ActivityInitial {
  id: string;
  month_no: number;
  title: string;
  description: string | null;
  work_area_id: string | null;
  target: string | null;
  due_date: string | null;
  status: string;
  progress: number;
  notes: string | null;
}

/**
 * Add / edit a plan activity. `mode`:
 * - "full": every field (administrators, chapter leads)
 * - "progress": status, progress and notes only (sub-chapter leads); tags within their sub-chapter
 */
export function ActivityForm({
  programId,
  startMonth,
  durationMonths,
  workAreas,
  initial,
  defaultMonth,
  mode,
  canTag,
  tagOptions,
  initialTags,
  readOnlyTags,
  initialLabels,
  areaTeams = {},
  returnTo,
}: {
  programId: string;
  startMonth: string;
  /** the plan's number of months (the program's duration) */
  durationMonths: number;
  workAreas: WorkArea[];
  initial?: ActivityInitial;
  defaultMonth?: number;
  mode: "full" | "progress";
  canTag: boolean;
  tagOptions: TagPickerOptions;
  initialTags: TagValue[];
  readOnlyTags: ReadOnlyTag[];
  initialLabels: Record<string, { name: string; detail: string; role: string | null }>;
  /** volunteers assigned to each work area (only ones this user may tag) */
  areaTeams?: AreaTeams;
  returnTo: string | null;
}) {
  const edit = !!initial;
  const done = useAfterSave();
  const f = useForm({
    month_no: String(initial?.month_no ?? defaultMonth ?? 1),
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    work_area_id: initial?.work_area_id ?? "",
    target: initial?.target ?? "",
    due_date: initial?.due_date ?? "",
    status: initial?.status ?? "not_started",
    progress: String(initial?.progress ?? 0),
    notes: initial?.notes ?? "",
    tags: initialTags,
  });
  const month = Number(f.values.month_no) || 1;
  const mStart = planMonthStart(startMonth, month);
  const mEnd = monthEnd(mStart);
  const areaChoices = workAreas.filter((w) => w.is_active || w.id === initial?.work_area_id);
  const back = `/programs/${programId}?tab=plan`;
  // suggestions: the volunteers already assigned to the activity's work area
  const areaId = mode === "full" ? f.values.work_area_id : initial?.work_area_id ?? "";
  const suggested = canTag && areaId ? areaTeams[areaId] ?? [] : [];
  const hasTag = (vid: string) => f.values.tags.some((t) => t.kind === "volunteer" && t.id === vid && t.work_area_ids.includes(areaId));
  function addSuggested(ids: string[]) {
    f.setValue(
      "tags",
      ids.reduce((tags, vid) => {
        const existing = tags.find((t) => t.kind === "volunteer" && t.id === vid);
        if (!existing) return [...tags, { kind: "volunteer" as const, id: vid, work_area_ids: [areaId] }];
        if (existing.work_area_ids.includes(areaId)) return tags;
        return tags.map((t) => (t === existing ? { ...t, work_area_ids: [...t.work_area_ids, areaId] } : t));
      }, f.values.tags),
    );
  }
  const areaName = workAreas.find((w) => w.id === areaId)?.name ?? "this work area";

  async function save() {
    const v = f.values;
    const body =
      mode === "full"
        ? { ...v, ...(canTag ? {} : { tags: undefined }) }
        : { status: v.status, progress: v.progress, notes: v.notes, ...(canTag ? { tags: v.tags } : {}) };
    const res = await f.submit<{ id: string }>(edit ? `/api/plan-activities/${initial!.id}` : `/api/programs/${programId}/plan/activities`, edit ? "PATCH" : "POST", body);
    if (!res.ok) return;
    done(edit ? "Activity updated" : "Activity added", returnTo, back);
  }

  return (
    <FormPage cancelHref={returnTo ?? back} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Add activity"}>
      <FormError message={f.formError} />
      {mode === "full" ? (
        <FormSection title="Activity">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Plan month" required error={f.errors.month_no}>
              <Select
                {...f.bind("month_no")}
                onChange={(e) => {
                  const next = e.target.value;
                  // keep the due date only if it still falls in the new month
                  const ns = planMonthStart(startMonth, Number(next));
                  f.setValues((s) => ({ ...s, month_no: next, due_date: s.due_date && s.due_date >= ns && s.due_date <= monthEnd(ns) ? s.due_date : "" }));
                }}
              >
                {Array.from({ length: durationMonths }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>Month {n} – {monthLabel(planMonthStart(startMonth, n))}</option>
                ))}
              </Select>
            </Field>
            <Field label="Title" required error={f.errors.title} className="sm:col-span-2"><Input {...f.bind("title")} maxLength={200} /></Field>
            <Field label="Work area" info="The program team (work area) responsible for this activity. Leave empty for the whole program." error={f.errors.work_area_id} hint={workAreas.length === 0 ? "The program has no work areas yet." : undefined}>
              <Select {...f.bind("work_area_id")}>
                <option value="">No specific work area</option>
                {areaChoices.map((w) => <option key={w.id} value={w.id}>{w.name}{w.is_active ? "" : " (deactivated)"}</option>)}
              </Select>
            </Field>
            <Field label="Target" error={f.errors.target} hint="e.g. 500 tickets sold"><Input {...f.bind("target")} maxLength={300} /></Field>
            <Field label="Due date" error={f.errors.due_date} hint={`Within ${monthLabel(mStart)}`}>
              <Input type="date" min={mStart} max={mEnd} {...f.bind("due_date")} />
            </Field>
          </div>
          <Field label="Description" error={f.errors.description}><Textarea rows={3} {...f.bind("description")} /></Field>
        </FormSection>
      ) : (
        initial && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-sm text-slate-600">
            <p className="font-medium text-slate-800">{initial.title}</p>
            <p className="mt-0.5 text-xs">Month {initial.month_no} – {monthLabel(planMonthStart(startMonth, initial.month_no))}{initial.due_date ? ` · due ${initial.due_date}` : ""}{initial.target ? ` · target: ${initial.target}` : ""}</p>
            {initial.description && <p className="mt-2 whitespace-pre-wrap">{initial.description}</p>}
            <p className="mt-2 text-xs text-slate-500">As a chapter lead you can update the status, progress and notes, and tag people in your chapter.</p>
          </div>
        )
      )}

      <FormSection title="Progress">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Status" error={f.errors.status}>
            <Select
              {...f.bind("status")}
              onChange={(e) => {
                const s = e.target.value;
                f.setValues((v) => ({ ...v, status: s, progress: s === "completed" ? "100" : s === "not_started" && v.progress === "100" ? "0" : v.progress }));
              }}
            >
              {PLAN_ACTIVITY_STATUSES.map((s) => <option key={s} value={s}>{PLAN_ACTIVITY_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label={`Progress (${f.values.progress || 0}%)`} error={f.errors.progress} className="sm:col-span-2">
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Number(f.values.progress) || 0}
                disabled={f.values.status === "completed"}
                onChange={(e) => f.setValue("progress", e.target.value)}
                className="h-2 flex-1 cursor-pointer accent-brand-600"
                aria-label="Progress percentage"
              />
              <Input inputMode="numeric" className="w-20" {...f.bind("progress")} disabled={f.values.status === "completed"} />
            </div>
          </Field>
        </div>
        <Field label="Notes" error={f.errors.notes}><Textarea rows={3} {...f.bind("notes")} /></Field>
      </FormSection>

      {canTag ? (
        <FormSection title="Who is responsible">
          {suggested.length > 0 && (
            <div className="rounded-xl border border-brand-100 bg-brand-50/50 px-3.5 py-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-700">
                  Assigned to <b className="font-medium">{areaName}</b> in this program:
                </p>
                {suggested.some((v) => !hasTag(v.id)) && (
                  <button type="button" className="tap rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100" onClick={() => addSuggested(suggested.map((v) => v.id))}>
                    Tag all
                  </button>
                )}
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {suggested.map((v) => {
                  const on = hasTag(v.id);
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        disabled={on}
                        onClick={() => addSuggested([v.id])}
                        title={v.unit}
                        className={
                          on
                            ? "rounded-full bg-brand-600 px-2.5 py-1 text-xs font-medium text-white"
                            : "tap rounded-full bg-white px-2.5 py-1 text-xs font-medium text-brand-800 ring-1 ring-inset ring-brand-200 hover:bg-brand-100"
                        }
                      >
                        {on ? "✓ " : "+ "}
                        {v.name}
                        {v.is_area_lead ? " (area lead)" : ""}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <TagPicker
            options={tagOptions}
            workAreas={workAreas}
            value={f.values.tags}
            onChange={(tags) => f.setValue("tags", tags)}
            readOnly={readOnlyTags}
            initialLabels={initialLabels}
            error={f.errors.tags}
            hint="Tag volunteers, affiliation / chapter leads, or a whole affiliation or chapter team. You can only tag people in your own units."
          />
        </FormSection>
      ) : (
        readOnlyTags.length > 0 && (
          <FormSection title="Who is responsible">
            <ul className="space-y-1 text-sm text-slate-600">
              {readOnlyTags.map((t) => <li key={`${t.kind}:${t.id}`}>{t.name} <span className="text-xs text-slate-400">{t.roles ?? t.unit}</span></li>)}
            </ul>
          </FormSection>
        )
      )}
    </FormPage>
  );
}
