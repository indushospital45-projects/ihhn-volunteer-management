"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Pencil } from "lucide-react";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { Modal } from "@/components/client/modal";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { DEFAULT_PROGRAM_DURATION, durationLabel, programEndDate, PROGRAM_DURATIONS, PROGRAM_STATUSES, PROGRAM_STATUS_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { UnitFields, type UnitOptionsProps } from "./unit-fields";
import { WorkAreaCheckboxes, type WorkAreaOption } from "./work-area-checkboxes";
import { peopleInArea, ProgramTeamEditor, type TeamEditorData } from "./program-team-editor";

export interface ProgramInitial {
  id?: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  duration_months: number;
  admin_notes: string | null;
  work_area_ids?: string[];
}

/** One plan activity, for the "shortening the duration" warning on the edit page. */
export interface PlanActivityBrief {
  title: string;
  month_no: number;
  month_label: string;
}

export function ProgramForm({
  initial,
  planActivities = [],
  team,
  workAreas,
  returnTo,
}: {
  initial?: ProgramInitial;
  /** the program's plan activities (edit page only) */
  planActivities?: PlanActivityBrief[];
  /** "Team & work areas": volunteer options plus the current assignments */
  team: TeamEditorData;
  workAreas: WorkAreaOption[];
  returnTo: string | null;
}) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    name: initial?.name ?? "",
    status: initial?.status ?? "active",
    start_date: initial?.start_date ?? "",
    duration_months: String(initial?.duration_months ?? DEFAULT_PROGRAM_DURATION),
    admin_notes: initial?.admin_notes ?? "",
    work_area_ids: initial?.work_area_ids ?? ([] as string[]),
    assignments: team.initial,
  });
  const [confirmRemove, setConfirmRemove] = useState(false);
  // unticking work areas that already have volunteers: asked first
  const [pendingAreas, setPendingAreas] = useState<{ ids: string[]; staffed: { name: string; count: number }[] } | null>(null);
  const selectedAreas = workAreas.filter((w) => f.values.work_area_ids.includes(w.id));
  function changeAreas(ids: string[]) {
    const removed = f.values.work_area_ids.filter((id) => !ids.includes(id));
    const staffed = removed
      .map((id) => ({ name: workAreas.find((w) => w.id === id)?.name ?? "Work area", count: peopleInArea(id, f.values.assignments, team.readOnly, team.hiddenByArea) }))
      .filter((x) => x.count > 0);
    if (staffed.length) setPendingAreas({ ids, staffed });
    else applyAreas(ids);
  }
  function applyAreas(ids: string[]) {
    f.setValues((v) => ({ ...v, work_area_ids: ids, assignments: v.assignments.filter((a) => ids.includes(a.work_area_id)) }));
    setPendingAreas(null);
  }
  const duration = Number(f.values.duration_months) || DEFAULT_PROGRAM_DURATION;
  const validStart = /^\d{4}-\d{2}-\d{2}$/.test(f.values.start_date) ? f.values.start_date : null;
  // shown only – the server calculates the stored end date the same way
  const endDate = validStart ? programEndDate(validStart, duration) : "";
  const beyond = planActivities.filter((a) => a.month_no > duration);
  async function save() {
    if (beyond.length && !confirmRemove) {
      f.setErrors({ duration_months: `${beyond.length} plan activit${beyond.length === 1 ? "y is" : "ies are"} after month ${duration}` });
      f.setFormError("Move or remove the plan activities listed below first, or confirm removing them.");
      return;
    }
    const body = { ...f.values, ...(beyond.length ? { remove_out_of_range_activities: true } : {}) };
    const res = await f.submit<{ id: string }>(edit ? `/api/programs/${initial!.id}` : "/api/programs", edit ? "PATCH" : "POST", body);
    if (!res.ok) return;
    done(edit ? "Program updated" : "Program created", returnTo, `/programs/${edit ? initial!.id : res.data.id}`);
  }
  return (
    <FormPage cancelHref={returnTo ?? (edit ? `/programs/${initial!.id}` : "/programs")} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create program"}>
      <FormError message={f.formError} />
      <Field label="Program name" required error={f.errors.name}><Input {...f.bind("name")} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Status" error={f.errors.status}>
          <Select {...f.bind("status")}>
            {PROGRAM_STATUSES.map((s) => <option key={s} value={s}>{PROGRAM_STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
        <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
        <Field
          label="Program Duration"
          required
          error={f.errors.duration_months}
          info="How many months the program runs from its start date. The plan shows one column per month; shortening it removes the months (and their activities) past the new end."
        >
          <Select
            {...f.bind("duration_months")}
            onChange={(e) => {
              f.setValue("duration_months", e.target.value);
              setConfirmRemove(false);
              f.setErrors({});
              f.setFormError(null);
            }}
          >
            {PROGRAM_DURATIONS.map((n) => <option key={n} value={n}>{durationLabel(n)}</option>)}
          </Select>
        </Field>
        <Field label="End date" hint={endDate ? `Ends ${formatDate(endDate)}` : "Calculated once a start date is set"}>
          <Input type="date" value={endDate} readOnly disabled aria-readonly tabIndex={-1} />
        </Field>
      </div>
      {beyond.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">
            The plan has {beyond.length} activit{beyond.length === 1 ? "y" : "ies"} after month {duration}. Move {beyond.length === 1 ? "it" : "them"} to months 1–{duration} in the plan, or remove {beyond.length === 1 ? "it" : "them"}:
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {beyond.map((a, i) => <li key={i}>{a.title} <span className="text-amber-700">(month {a.month_no} – {a.month_label})</span></li>)}
          </ul>
          <label className="mt-2 flex items-start gap-2">
            <input type="checkbox" className="mt-0.5" checked={confirmRemove} onChange={(e) => setConfirmRemove(e.target.checked)} />
            <span>Permanently delete {beyond.length === 1 ? "this activity" : `these ${beyond.length} activities`} when saving (their tags are removed; tasks created from them are kept).</span>
          </label>
        </div>
      )}
      <WorkAreaCheckboxes
        options={workAreas}
        value={f.values.work_area_ids}
        onChange={changeAreas}
        error={f.errors.work_area_ids}
        hint="The areas this program covers. Assign volunteers to each one below; plan activities can use these areas too."
      />
      <div>
        <h2 className="mb-1 text-sm font-medium text-slate-700">Team & work areas</h2>
        <p className="mb-3 text-xs text-slate-500">Assign active volunteers to each work area. A volunteer can work in several areas; tick “Area lead” for the person leading an area.</p>
        <ProgramTeamEditor
          areas={selectedAreas}
          options={team.options}
          value={f.values.assignments}
          onChange={(v) => f.setValue("assignments", v)}
          readOnly={team.readOnly}
          hiddenByArea={team.hiddenByArea}
          labels={team.labels}
          error={f.errors.assignments ?? Object.entries(f.errors).find(([k, v]) => k.startsWith("assignments.") && v)?.[1]}
        />
      </div>
      <Modal
        open={!!pendingAreas}
        onClose={() => setPendingAreas(null)}
        title="Remove work areas with volunteers?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingAreas(null)}>Keep them</Button>
            <Button variant="danger" onClick={() => pendingAreas && applyAreas(pendingAreas.ids)}>Remove</Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-slate-700">
          <p>These work areas already have volunteers assigned:</p>
          <ul className="list-disc pl-5">
            {pendingAreas?.staffed.map((x) => <li key={x.name}>{x.name} – {x.count} volunteer{x.count === 1 ? "" : "s"}</li>)}
          </ul>
          <p className="text-slate-500">Their assignments are removed when you save the program.</p>
        </div>
      </Modal>
      <Field label="Admin Notes" error={f.errors.admin_notes} hint="Internal – not shown to Viewer / read-only users or in their exports.">
        <Textarea rows={6} {...f.bind("admin_notes")} />
      </Field>
    </FormPage>
  );
}

/** "Team & work areas" of a program (administrators, and leads for their own volunteers). */
export function ProgramTeamForm({
  programId,
  areas,
  team,
  returnTo,
}: {
  programId: string;
  /** the program's selected work areas */
  areas: WorkAreaOption[];
  team: TeamEditorData;
  returnTo: string | null;
}) {
  const done = useAfterSave();
  const f = useForm({ assignments: team.initial });
  const back = `/programs/${programId}?tab=team`;
  async function save() {
    const res = await f.submit(`/api/programs/${programId}/team`, "PUT");
    if (!res.ok) return;
    done("Team saved", returnTo, back);
  }
  return (
    <FormPage cancelHref={returnTo ?? back} busy={f.busy} onSave={save} saveLabel="Save team">
      <FormError message={f.formError} />
      <ProgramTeamEditor
        areas={areas}
        options={team.options}
        value={f.values.assignments}
        onChange={(v) => f.setValue("assignments", v)}
        readOnly={team.readOnly}
        hiddenByArea={team.hiddenByArea}
        labels={team.labels}
        error={f.errors.assignments ?? Object.entries(f.errors).find(([k, v]) => k.startsWith("assignments.") && v)?.[1]}
      />
    </FormPage>
  );
}

/** Link a program to a unit. Either the program is fixed (program page) or the unit is fixed (chapter pages). */
export function LinkProgramButton({
  programId,
  programs,
  units,
  fixed,
}: {
  programId?: string;
  programs?: { id: string; name: string }[];
  units?: UnitOptionsProps;
  fixed?: { chapterId: string; subChapterId: string | null };
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const f = useForm({ program_id: programId ?? "", chapter_id: fixed?.chapterId ?? "", sub_chapter_id: fixed?.subChapterId ?? "", start_date: "", notes: "" });
  async function save() {
    if (!f.values.program_id) {
      f.setErrors({ program_id: "Select a program" });
      return;
    }
    const { program_id, ...body } = f.values;
    const res = await f.submit(`/api/programs/${program_id}/associations`, "POST", body);
    if (!res.ok) return;
    toast("Program linked");
    setOpen(false);
    f.reset();
    router.refresh();
  }
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Link2 className="h-4 w-4" /> Link program
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Link program"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={f.busy} onClick={save}>Link</Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormError message={f.formError} />
          {!programId && (
            <Field label="Program" required error={f.errors.program_id}>
              <Select {...f.bind("program_id")}>
                <option value="">Select a program…</option>
                {(programs ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          )}
          {!fixed && units && (
            <UnitFields
              options={units}
              chapterId={f.values.chapter_id}
              subChapterId={f.values.sub_chapter_id}
              errors={f.errors}
              subLabel="Chapter (leave empty to link the whole affiliation)"
              onChange={(c, s) => f.setValues((v) => ({ ...v, chapter_id: c, sub_chapter_id: s }))}
            />
          )}
          <Field label="Start date" error={f.errors.start_date} hint="Defaults to today"><Input type="date" {...f.bind("start_date")} /></Field>
          <Field label="Notes" error={f.errors.notes}><Textarea rows={2} {...f.bind("notes")} /></Field>
        </div>
      </Modal>
    </>
  );
}

/** Correct the dates and notes of a program link. */
export function EditProgramLinkButton({ id, unit, startDate, endDate, notes }: { id: string; unit: string; startDate: string | null; endDate: string | null; notes: string | null }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const f = useForm({ action: "edit", start_date: startDate ?? "", end_date: endDate ?? "", notes: notes ?? "" });
  async function save() {
    const res = await f.submit(`/api/program-associations/${id}`, "PATCH");
    if (!res.ok) return;
    toast("Program link updated");
    setOpen(false);
    router.refresh();
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}><Pencil className="h-4 w-4" /> Edit</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Edit program link"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={f.busy} onClick={save}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{unit}</p>
          <FormError message={f.formError} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
            <Field label="End date" error={f.errors.end_date}><Input type="date" {...f.bind("end_date")} /></Field>
          </div>
          <Field label="Notes" error={f.errors.notes}><Textarea rows={3} {...f.bind("notes")} /></Field>
        </div>
      </Modal>
    </>
  );
}
