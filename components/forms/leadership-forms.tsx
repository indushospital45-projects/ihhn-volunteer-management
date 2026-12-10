"use client";
// Management roles ("leadership" in the database and API).
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { Modal } from "@/components/client/modal";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { todayIso } from "@/lib/format";
import { UnitFields, type UnitOptionsProps } from "./unit-fields";

export interface RoleOption {
  id: string;
  name: string;
  level: "chapter" | "sub_chapter" | "any";
}
export interface VolunteerOption {
  id: string;
  full_name: string;
  volunteer_code: string;
  chapter_id: string;
  sub_chapter_id: string | null;
}

/** Assign a management role (full page). If `fixed` is given the unit is locked. */
export function AssignManagementForm({
  roles,
  volunteers,
  units,
  initial,
  fixed,
  returnTo,
}: {
  roles: RoleOption[];
  volunteers: VolunteerOption[];
  units: UnitOptionsProps;
  initial?: { chapterId: string; subChapterId: string | null };
  fixed?: boolean;
  returnTo: string | null;
}) {
  const done = useAfterSave();
  const f = useForm({
    chapter_id: initial?.chapterId ?? "",
    sub_chapter_id: initial?.subChapterId ?? "",
    role_id: "",
    volunteer_id: "",
    start_date: todayIso(),
    notes: "",
  });
  const level = f.values.sub_chapter_id ? "sub_chapter" : "chapter";
  const roleList = roles.filter((r) => r.level === "any" || r.level === level);
  const people = useMemo(
    () =>
      volunteers.filter(
        (v) => v.chapter_id === f.values.chapter_id && (!f.values.sub_chapter_id || v.sub_chapter_id === f.values.sub_chapter_id),
      ),
    [volunteers, f.values.chapter_id, f.values.sub_chapter_id],
  );

  async function save() {
    const res = await f.submit("/api/leadership", "POST");
    if (!res.ok) return;
    done("Management role assigned", returnTo, "/management");
  }

  return (
    <FormPage cancelHref={returnTo ?? "/management"} busy={f.busy} onSave={save} saveLabel="Assign management role">
      <FormError message={f.formError} />
      {fixed ? (
        <p className="text-sm text-slate-600">
          Unit: <b>{units.chapters.find((c) => c.id === f.values.chapter_id)?.name}</b>
          {f.values.sub_chapter_id && <> / <b>{units.subChapters.find((s) => s.id === f.values.sub_chapter_id)?.name}</b></>}
        </p>
      ) : (
        <UnitFields
          options={units}
          chapterId={f.values.chapter_id}
          subChapterId={f.values.sub_chapter_id}
          errors={f.errors}
          subLabel="Chapter (leave empty for an affiliation role)"
          onChange={(c, s) => f.setValues((v) => ({ ...v, chapter_id: c, sub_chapter_id: s, volunteer_id: "", role_id: "" }))}
        />
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Management role" required error={f.errors.role_id} hint={level === "sub_chapter" ? "Showing chapter roles" : "Showing affiliation roles"}>
          <Select {...f.bind("role_id")}>
            <option value="">Select a role…</option>
            {roleList.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        <Field label="Volunteer" required error={f.errors.volunteer_id} hint={f.values.chapter_id && people.length === 0 ? "No active volunteers in this unit yet – add the volunteer first." : "Only members of this unit can hold its roles."}>
          <Select {...f.bind("volunteer_id")} disabled={!f.values.chapter_id}>
            <option value="">Select a volunteer…</option>
            {people.map((v) => <option key={v.id} value={v.id}>{v.full_name} ({v.volunteer_code})</option>)}
          </Select>
        </Field>
        <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
      </div>
      <Field label="Notes" error={f.errors.notes}><Textarea rows={3} {...f.bind("notes")} /></Field>
    </FormPage>
  );
}

/** Correct the start date and notes of a management role (current or past) – full page. */
export function EditManagementForm({
  id,
  startDate,
  endDate,
  notes,
  returnTo,
  fallback,
}: {
  id: string;
  startDate: string;
  endDate: string | null;
  notes: string | null;
  returnTo: string | null;
  fallback: string;
}) {
  const done = useAfterSave();
  const f = useForm({ action: "edit", start_date: startDate, notes: notes ?? "" });
  async function save() {
    const res = await f.submit(`/api/leadership/${id}`, "PATCH");
    if (!res.ok) return;
    done("Management role updated", returnTo, fallback);
  }
  return (
    <FormPage cancelHref={returnTo ?? fallback} busy={f.busy} onSave={save} saveLabel="Save changes">
      <FormError message={f.formError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Start date" required error={f.errors.start_date} hint={endDate ? `Ended ${endDate}` : undefined}>
          <Input type="date" max={endDate ?? undefined} {...f.bind("start_date")} />
        </Field>
      </div>
      <Field label="Notes" error={f.errors.notes}><Textarea rows={4} {...f.bind("notes")} /></Field>
    </FormPage>
  );
}

/** Ends a role. A confirmation dialog (with the end date), not a create / edit form. */
export function EndLeadershipButton({ id, name, role, startDate }: { id: string; name: string; role: string; startDate: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const f = useForm({ action: "end", end_date: todayIso(), notes: "" });
  async function save() {
    const res = await f.submit(`/api/leadership/${id}`, "PATCH");
    if (!res.ok) return;
    toast("Management role ended");
    setOpen(false);
    router.refresh();
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>End role</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`End ${name}'s role`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={f.busy} onClick={save}>End role</Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {name} will no longer be <b>{role}</b>. The role stays in the management history.
          </p>
          <FormError message={f.formError} />
          <Field label="End date" required error={f.errors.end_date} hint={`Started ${startDate}`}><Input type="date" min={startDate} {...f.bind("end_date")} /></Field>
          <Field label="Reason / notes" error={f.errors.notes}><Textarea rows={2} {...f.bind("notes")} /></Field>
        </div>
      </Modal>
    </>
  );
}
