"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { api } from "@/components/client/api";
import { ONBOARDING_LABELS, ONBOARDING_STATUSES, VOLUNTEER_STATUSES, VOLUNTEER_STATUS_LABELS } from "@/lib/constants";
import { UnitFields, type UnitOptionsProps } from "./unit-fields";

export interface VolunteerInitial {
  id?: string;
  full_name: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  chapter_id: string;
  sub_chapter_id: string | null;
  city: string | null;
  designation: string | null;
  profession: string | null;
  date_of_birth: string | null;
  start_date: string | null;
  status: string;
  onboarding_status: string;
  skills: string | null;
  current_responsibilities: string | null;
  notes: string | null;
  program_ids: string[];
}

interface Dup {
  id: string;
  volunteer_code: string;
  full_name: string;
  chapter_name: string;
  reason: string;
}

export function VolunteerForm({
  initial,
  units,
  programs,
  showDob,
  requireSub,
}: {
  initial?: VolunteerInitial;
  units: UnitOptionsProps;
  programs: { id: string; name: string }[];
  showDob: boolean;
  requireSub?: boolean;
}) {
  const edit = !!initial?.id;
  const router = useRouter();
  const toast = useToast();
  const f = useForm({
    full_name: initial?.full_name ?? "",
    email: initial?.email ?? "",
    phone_code: initial?.phone_code ?? "",
    phone: initial?.phone ?? "",
    chapter_id: initial?.chapter_id ?? (units.chapters.length === 1 ? units.chapters[0].id : ""),
    sub_chapter_id: initial?.sub_chapter_id ?? (units.subChapters.length === 1 ? units.subChapters[0].id : ""),
    city: initial?.city ?? "",
    designation: initial?.designation ?? "",
    profession: initial?.profession ?? "",
    date_of_birth: initial?.date_of_birth ?? "",
    start_date: initial?.start_date ?? "",
    status: initial?.status ?? "active",
    onboarding_status: initial?.onboarding_status ?? "not_started",
    skills: initial?.skills ?? "",
    current_responsibilities: initial?.current_responsibilities ?? "",
    notes: initial?.notes ?? "",
  });
  const [programIds, setProgramIds] = useState<string[]>(initial?.program_ids ?? []);
  const [dups, setDups] = useState<Dup[]>([]);
  const [confirmDup, setConfirmDup] = useState(false);

  async function checkDuplicates() {
    const v = f.values;
    if (!v.email && !(v.full_name && v.date_of_birth) && !v.phone) return;
    const res = await api<{ duplicates: Dup[] }>("/api/volunteers/check-duplicates", "POST", {
      full_name: v.full_name,
      email: v.email,
      phone: v.phone,
      date_of_birth: v.date_of_birth,
      exclude_id: initial?.id ?? "",
    });
    if (res.ok) setDups(res.data.duplicates);
  }

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    const body: Record<string, unknown> = { ...f.values, program_ids: programIds };
    if (!showDob) delete body.date_of_birth;
    if (!edit && confirmDup) body.confirm_not_duplicate = true;
    f.setBusy(true);
    const res = await api<{ id: string; volunteer_code?: string; duplicates?: Dup[] }>(edit ? `/api/volunteers/${initial!.id}` : "/api/volunteers", edit ? "PATCH" : "POST", body);
    f.setBusy(false);
    if (!res.ok) {
      f.setFormError(res.error);
      f.setErrors(res.fieldErrors ?? {});
      if (res.status === 409 && !edit) {
        await checkDuplicates();
        if (res.error.startsWith("Possible duplicate")) setConfirmDup(false);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    toast(edit ? "Volunteer updated" : `Volunteer added${res.data.volunteer_code ? ` (${res.data.volunteer_code})` : ""}`);
    router.push(`/volunteers/${edit ? initial!.id : res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      <FormError message={f.formError} />
      {dups.length > 0 && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
          <p className="font-medium">Possible duplicate{dups.length > 1 ? "s" : ""} found</p>
          <ul className="mt-1 list-disc pl-5">
            {dups.map((d) => (
              <li key={d.id}>
                <Link href={`/volunteers/${d.id}`} target="_blank" className="underline">{d.full_name} ({d.volunteer_code})</Link> – {d.chapter_name} · {d.reason}
              </li>
            ))}
          </ul>
          {!edit && !dups.some((d) => d.reason === "Same email") && (
            <label className="mt-3 flex items-center gap-2">
              <input type="checkbox" checked={confirmDup} onChange={(e) => setConfirmDup(e.target.checked)} />
              This is a different person – save anyway
            </label>
          )}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Personal & contact</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={f.errors.full_name}><Input autoComplete="off" {...f.bind("full_name")} onBlur={checkDuplicates} /></Field>
          <Field label="Email" error={f.errors.email}><Input type="email" autoComplete="off" {...f.bind("email")} onBlur={checkDuplicates} /></Field>
          <div className="grid grid-cols-[110px_1fr] gap-2">
            <Field label="Dial code" error={f.errors.phone_code}><Input placeholder="+1" {...f.bind("phone_code")} /></Field>
            <Field label="Phone / WhatsApp" error={f.errors.phone}><Input inputMode="tel" {...f.bind("phone")} onBlur={checkDuplicates} /></Field>
          </div>
          <Field label="City / location" error={f.errors.city}><Input {...f.bind("city")} /></Field>
          {showDob && (
            <Field label="Date of birth" error={f.errors.date_of_birth} hint="Used for age analytics; visible only to leads and administrators.">
              <Input type="date" max={new Date().toISOString().slice(0, 10)} {...f.bind("date_of_birth")} onBlur={checkDuplicates} />
            </Field>
          )}
          <Field label="Profession" error={f.errors.profession}><Input {...f.bind("profession")} /></Field>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Chapter & role</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UnitFields
            options={units}
            chapterId={f.values.chapter_id}
            subChapterId={f.values.sub_chapter_id}
            errors={f.errors}
            subRequired={requireSub}
            onChange={(c, s) => f.setValues((v) => ({ ...v, chapter_id: c, sub_chapter_id: s }))}
          />
          <Field label="Designation / role in team" error={f.errors.designation} hint="Leadership positions are managed under Leadership."><Input {...f.bind("designation")} /></Field>
          <Field label="Volunteer since" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
          <Field label="Status" error={f.errors.status}>
            <Select {...f.bind("status")}>
              {VOLUNTEER_STATUSES.map((s) => <option key={s} value={s}>{VOLUNTEER_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label="SOP / onboarding status" error={f.errors.onboarding_status}>
            <Select {...f.bind("onboarding_status")}>
              {ONBOARDING_STATUSES.map((s) => <option key={s} value={s}>{ONBOARDING_LABELS[s]}</option>)}
            </Select>
          </Field>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">Programs & work</h2>
        <Field label="Programs supported" error={f.errors.program_ids}>
          {programs.length === 0 ? (
            <p className="text-sm text-slate-500">No programs have been created yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {programs.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    checked={programIds.includes(p.id)}
                    onChange={(e) => setProgramIds((ids) => (e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id)))}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          )}
        </Field>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Skills & expertise" error={f.errors.skills}><Textarea rows={3} {...f.bind("skills")} /></Field>
          <Field label="Current responsibilities" error={f.errors.current_responsibilities}><Textarea rows={3} {...f.bind("current_responsibilities")} /></Field>
        </div>
        <Field label="Administrative notes" error={f.errors.notes} hint="Not visible to read-only users." className="mt-4">
          <Textarea rows={3} {...f.bind("notes")} />
        </Field>
      </section>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" loading={f.busy}>{edit ? "Save changes" : "Add volunteer"}</Button>
      </div>
    </form>
  );
}
