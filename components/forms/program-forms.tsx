"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Pencil } from "lucide-react";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { Modal } from "@/components/client/modal";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { PROGRAM_STATUSES, PROGRAM_STATUS_LABELS } from "@/lib/constants";
import { UnitFields, type UnitOptionsProps } from "./unit-fields";

export interface ProgramInitial {
  id?: string;
  name: string;
  description: string | null;
  status: string;
  start_date: string | null;
  end_date: string | null;
  coordinator_volunteer_id: string | null;
  notes: string | null;
}

export function ProgramForm({
  initial,
  coordinators,
  returnTo,
}: {
  initial?: ProgramInitial;
  coordinators: { id: string; full_name: string; unit: string }[];
  returnTo: string | null;
}) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    status: initial?.status ?? "active",
    start_date: initial?.start_date ?? "",
    end_date: initial?.end_date ?? "",
    coordinator_volunteer_id: initial?.coordinator_volunteer_id ?? "",
    notes: initial?.notes ?? "",
  });
  async function save() {
    const res = await f.submit<{ id: string }>(edit ? `/api/programs/${initial!.id}` : "/api/programs", edit ? "PATCH" : "POST");
    if (!res.ok) return;
    done(edit ? "Program updated" : "Program created", returnTo, `/programs/${edit ? initial!.id : res.data.id}`);
  }
  return (
    <FormPage cancelHref={returnTo ?? (edit ? `/programs/${initial!.id}` : "/programs")} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create program"}>
      <FormError message={f.formError} />
      <Field label="Program name" required error={f.errors.name}><Input {...f.bind("name")} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Status" error={f.errors.status}>
          <Select {...f.bind("status")}>
            {PROGRAM_STATUSES.map((s) => <option key={s} value={s}>{PROGRAM_STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
        <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
        <Field label="End date" error={f.errors.end_date}><Input type="date" {...f.bind("end_date")} /></Field>
      </div>
      <Field label="Coordinator" error={f.errors.coordinator_volunteer_id} hint="Optional – any volunteer">
        <Select {...f.bind("coordinator_volunteer_id")}>
          <option value="">No coordinator</option>
          {coordinators.map((c) => <option key={c.id} value={c.id}>{c.full_name} – {c.unit}</option>)}
        </Select>
      </Field>
      <Field label="Description" error={f.errors.description}><Textarea rows={4} {...f.bind("description")} /></Field>
      <Field label="Notes" error={f.errors.notes}><Textarea rows={3} {...f.bind("notes")} /></Field>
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
              subLabel="Sub-chapter (leave empty to link the whole main chapter)"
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
