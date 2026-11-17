"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { Modal } from "@/components/client/modal";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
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

/** Assign a leadership role. If `fixed` is given the unit is locked (chapter / sub-chapter pages). */
export function AssignLeaderButton({
  roles,
  volunteers,
  units,
  fixed,
}: {
  roles: RoleOption[];
  volunteers: VolunteerOption[];
  units?: UnitOptionsProps;
  fixed?: { chapterId: string; subChapterId: string | null };
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const f = useForm({
    chapter_id: fixed?.chapterId ?? "",
    sub_chapter_id: fixed?.subChapterId ?? "",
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
    toast("Leadership role assigned");
    setOpen(false);
    f.reset();
    router.refresh();
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Assign leader
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Assign leadership role"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={f.busy} onClick={save}>Assign</Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormError message={f.formError} />
          {!fixed && units && (
            <UnitFields
              options={units}
              chapterId={f.values.chapter_id}
              subChapterId={f.values.sub_chapter_id}
              errors={f.errors}
              subLabel="Sub-chapter (leave empty for a main-chapter role)"
              onChange={(c, s) => f.setValues((v) => ({ ...v, chapter_id: c, sub_chapter_id: s, volunteer_id: "", role_id: "" }))}
            />
          )}
          <Field label="Role" required error={f.errors.role_id} hint={level === "sub_chapter" ? "Showing sub-chapter roles" : "Showing main-chapter roles"}>
            <Select {...f.bind("role_id")}>
              <option value="">Select a role…</option>
              {roleList.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
          <Field label="Volunteer" required error={f.errors.volunteer_id} hint={people.length === 0 ? "No active volunteers in this unit yet – add the volunteer first." : "Only members of this unit can hold its roles."}>
            <Select {...f.bind("volunteer_id")} disabled={!f.values.chapter_id}>
              <option value="">Select a volunteer…</option>
              {people.map((v) => <option key={v.id} value={v.id}>{v.full_name} ({v.volunteer_code})</option>)}
            </Select>
          </Field>
          <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
          <Field label="Notes" error={f.errors.notes}><Textarea rows={2} {...f.bind("notes")} /></Field>
        </div>
      </Modal>
    </>
  );
}

export function EndLeadershipButton({ id, name, role, startDate }: { id: string; name: string; role: string; startDate: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const f = useForm({ action: "end", end_date: todayIso(), notes: "" });
  async function save() {
    const res = await f.submit(`/api/leadership/${id}`, "PATCH");
    if (!res.ok) return;
    toast("Leadership assignment ended");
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
            {name} will no longer be <b>{role}</b>. The assignment stays in the leadership history.
          </p>
          <FormError message={f.formError} />
          <Field label="End date" required error={f.errors.end_date} hint={`Started ${startDate}`}><Input type="date" min={startDate} {...f.bind("end_date")} /></Field>
          <Field label="Reason / notes" error={f.errors.notes}><Textarea rows={2} {...f.bind("notes")} /></Field>
        </div>
      </Modal>
    </>
  );
}

/** Correct the start date and notes of an assignment (current or past). */
export function EditLeadershipButton({ id, name, role, startDate, endDate, notes }: { id: string; name: string; role: string; startDate: string; endDate: string | null; notes: string | null }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const f = useForm({ action: "edit", start_date: startDate, notes: notes ?? "" });
  async function save() {
    const res = await f.submit(`/api/leadership/${id}`, "PATCH");
    if (!res.ok) return;
    toast("Leadership assignment updated");
    setOpen(false);
    router.refresh();
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}><Pencil className="h-4 w-4" /> Edit</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Edit ${name}'s assignment`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={f.busy} onClick={save}>Save</Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Role: <b>{role}</b>{endDate ? ` · ended ${endDate}` : ""}</p>
          <FormError message={f.formError} />
          <Field label="Start date" required error={f.errors.start_date}><Input type="date" max={endDate ?? undefined} {...f.bind("start_date")} /></Field>
          <Field label="Notes" error={f.errors.notes}><Textarea rows={3} {...f.bind("notes")} /></Field>
        </div>
      </Modal>
    </>
  );
}
