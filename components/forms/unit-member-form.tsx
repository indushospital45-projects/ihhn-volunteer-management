"use client";
import { useMemo, useState } from "react";
import { InfoTip } from "@/components/client/info-tip";
import Link from "next/link";
import clsx from "clsx";
import { Search, UserPlus, Users } from "lucide-react";
import { Field, FormError, Input, RadioGroup, Select, Textarea } from "@/components/client/form";
import { useForm } from "@/components/client/use-form";
import { FormPage, FormSection, useAfterSave } from "@/components/client/form-page";
import {
  MEMBER_POSITION_SUGGESTIONS,
  MEMBER_STATUSES,
  MEMBER_STATUS_LABELS,
  MEMBER_TYPES,
  MEMBER_TYPE_LABELS,
  type MemberLevel,
  type MemberType,
  unitPath,
} from "@/lib/constants";

/** A volunteer the user can pick (their scope); chapter_id / sub_chapter_id tell whether they belong to this unit. */
export interface MemberVolunteerOption {
  id: string;
  full_name: string;
  volunteer_code: string;
  chapter_id: string;
  sub_chapter_id: string | null;
  unit: string;
}

export interface UnitMemberInitial {
  id: string;
  volunteer_id: string;
  full_name: string;
  member_type: MemberType;
  position: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  notes: string | null;
}

const MAX_RESULTS = 50;

/** Add or edit a Board / Executive / Non-Executive member of an affiliation or a chapter (→ Members tab). */
export function UnitMemberForm({
  unit,
  volunteers,
  initial,
  defaultType = "board",
  returnTo,
}: {
  /** the affiliation (table chapters) or chapter (table sub_chapters) */
  unit: { level: MemberLevel; id: string; name: string };
  /** active volunteers in the user's scope (only needed when adding) */
  volunteers: MemberVolunteerOption[];
  initial?: UnitMemberInitial;
  defaultType?: MemberType;
  returnTo: string | null;
}) {
  const edit = !!initial;
  const tabHref = `${unitPath(unit.level, unit.id)}?tab=members`;
  const back = returnTo ?? tabHref;
  // the unit's own volunteers: a chapter's team, or everyone in the affiliation
  const inUnit = (v: MemberVolunteerOption) => (unit.level === "affiliation" ? v.chapter_id === unit.id : v.sub_chapter_id === unit.id);
  const done = useAfterSave();
  const f = useForm({
    member_type: initial?.member_type ?? defaultType,
    position: initial?.position ?? "",
    start_date: initial?.start_date ?? (edit ? "" : new Date().toISOString().slice(0, 10)),
    end_date: initial?.end_date ?? "",
    status: initial?.status ?? "active",
    notes: initial?.notes ?? "",
    volunteer_id: "",
    first_name: "",
    last_name: "",
    email: "",
    phone_code: "",
    phone: "",
  });
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [allScope, setAllScope] = useState(false);
  const [q, setQ] = useState("");

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pool = useMemo(() => (allScope ? volunteers : volunteers.filter(inUnit)), [allScope, volunteers, unit.id, unit.level]);
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = pool.filter((v) => terms.every((t) => `${v.full_name} ${v.volunteer_code} ${v.unit}`.toLowerCase().includes(t)));
  const picked = volunteers.find((v) => v.id === f.values.volunteer_id) ?? null;
  // error keys of the new person come back as "new_person.first_name"
  const err = (k: string) => f.errors[k] ?? f.errors[`new_person.${k}`];

  async function save() {
    const v = f.values;
    const body: Record<string, unknown> = {
      member_type: v.member_type,
      position: v.position,
      start_date: v.start_date,
      end_date: v.end_date,
      status: v.status,
      notes: v.notes,
    };
    if (!edit) {
      if (mode === "existing") body.volunteer_id = v.volunteer_id;
      else body.new_person = { first_name: v.first_name, last_name: v.last_name, email: v.email, phone_code: v.phone_code, phone: v.phone };
    }
    const res = await f.submit(edit ? `/api/chapter-members/${initial!.id}` : `/api/${unit.level === "affiliation" ? "chapters" : "sub-chapters"}/${unit.id}/members`, edit ? "PATCH" : "POST", body);
    if (!res.ok) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    done(edit ? "Member updated" : `${MEMBER_TYPE_LABELS[v.member_type as MemberType]} member added`, returnTo, tabHref);
  }

  return (
    <FormPage cancelHref={back} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Add member"}>
      <FormError message={f.formError} />

      <FormSection title="Person">
        {edit ? (
          <p className="text-sm">
            <Link href={`/volunteers/${initial!.volunteer_id}`} className="font-medium text-brand-700 hover:underline">{initial!.full_name}</Link>
            <span className="text-slate-500"> – the person cannot be changed; end this membership and add a new one instead.</span>
          </p>
        ) : (
          <>
            <div role="radiogroup" aria-label="Who is the member?" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  ["existing", "Existing volunteer", Users],
                  ["new", "Add new person", UserPlus],
                ] as const
              ).map(([key, label, Icon]) => (
                <label
                  key={key}
                  className={clsx(
                    "flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition focus-within:ring-4 focus-within:ring-brand-500/15",
                    mode === key ? "border-brand-500 bg-brand-50/60 font-medium text-slate-900" : "border-slate-200 text-slate-700 hover:border-slate-300",
                  )}
                >
                  <input type="radio" name="member_mode" checked={mode === key} onChange={() => setMode(key)} className="h-4 w-4 text-brand-600" />
                  <Icon className="h-4 w-4 text-slate-500" aria-hidden />
                  {label}
                </label>
              ))}
            </div>

            {mode === "existing" ? (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="relative block min-w-0 flex-1">
                    <span className="sr-only">Search volunteers</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
                    <input
                      type="search"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Search by name, volunteer ID or chapter…"
                      className="block w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={allScope} onChange={(e) => setAllScope(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-brand-600" />
                    Search all volunteers I can see
                  </label>
                </div>
                <p className="mb-2 text-xs text-slate-500">
                  {allScope ? "Showing active volunteers in all your affiliations and chapters." : `Showing active volunteers of ${unit.name}.`}
                  {picked && (
                    <>
                      {" "}Selected: <b className="text-slate-800">{picked.full_name}</b> ({picked.volunteer_code})
                    </>
                  )}
                </p>
                <ul role="listbox" aria-label="Volunteers" aria-invalid={err("volunteer_id") ? true : undefined} className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 p-1">
                  {matches.slice(0, MAX_RESULTS).map((v) => {
                    const on = v.id === f.values.volunteer_id;
                    return (
                      <li key={v.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={on}
                          onClick={() => {
                            f.setValue("volunteer_id", v.id);
                            if (f.errors.volunteer_id) f.setErrors((er) => ({ ...er, volunteer_id: "" }));
                          }}
                          className={clsx("tap flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm", on ? "bg-brand-50 font-medium text-brand-800" : "hover:bg-slate-50")}
                        >
                          <span className="min-w-0 truncate">
                            {v.full_name} <span className="text-xs text-slate-400">{v.volunteer_code}</span>
                          </span>
                          <span className="shrink-0 truncate text-xs text-slate-500">{v.unit}</span>
                        </button>
                      </li>
                    );
                  })}
                  {matches.length === 0 && (
                    <li className="px-3 py-3 text-sm text-slate-500">
                      {pool.length === 0
                        ? allScope
                          ? "No active volunteers in your scope yet."
                          : `${unit.name} has no active volunteers yet. Tick “Search all volunteers I can see” or use “Add new person”.`
                        : `No matches for “${q}”.`}
                    </li>
                  )}
                  {matches.length > MAX_RESULTS && <li className="px-3 py-1 text-xs text-slate-400">{matches.length - MAX_RESULTS} more – type to narrow the list.</li>}
                </ul>
                {err("volunteer_id") && <p className="mt-1 text-xs font-medium text-red-600">{err("volunteer_id")}</p>}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <p className="text-xs text-slate-500 sm:col-span-2">
                  The person is added as a volunteer of {unit.name}{unit.level === "affiliation" ? " (affiliation level, no chapter)" : ""} with these details; their profile can be completed later.
                </p>
                <Field label="First Name" required error={err("first_name")}><Input autoComplete="off" {...f.bind("first_name")} /></Field>
                <Field label="Last Name" required error={err("last_name")}><Input autoComplete="off" {...f.bind("last_name")} /></Field>
                <Field label="Email" required error={err("email")}><Input type="email" autoComplete="off" {...f.bind("email")} /></Field>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <Field label="Dial code" error={err("phone_code")}><Input placeholder="+1" inputMode="tel" {...f.bind("phone_code")} /></Field>
                  <Field label="Phone Number" required error={err("phone")}><Input inputMode="tel" {...f.bind("phone")} /></Field>
                </div>
              </div>
            )}
          </>
        )}
      </FormSection>

      <FormSection title="Membership">
        <RadioGroup
          legend={
            <>
              Member type
              <InfoTip text="Board: the governing board. Executive: office holders who run the affiliation or chapter day to day. Non-Executive: other members without an executive role." align="left" />
            </>
          }
          name="member_type"
          required
          columns={3}
          options={MEMBER_TYPES.map((t) => ({ value: t, label: MEMBER_TYPE_LABELS[t] }))}
          value={f.values.member_type}
          error={f.errors.member_type}
          onChange={(v) => f.setValue("member_type", v as MemberType)}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Position / title" error={f.errors.position} hint="Choose a suggestion or type your own.">
            <Input list="member-position-suggestions" maxLength={120} {...f.bind("position")} />
          </Field>
          <datalist id="member-position-suggestions">
            {MEMBER_POSITION_SUGGESTIONS.map((p) => <option key={p} value={p} />)}
          </datalist>
          <Field label="Status" error={f.errors.status} hint="Former keeps the membership as history.">
            <Select {...f.bind("status")}>
              {MEMBER_STATUSES.map((s) => <option key={s} value={s}>{MEMBER_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field label="Start date" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
          <Field label="End date" error={f.errors.end_date} hint="Optional. Set automatically to today when a membership is ended.">
            <Input type="date" {...f.bind("end_date")} />
          </Field>
          <Field label="Notes" error={f.errors.notes} hint="Not visible to read-only users." className="sm:col-span-2">
            <Textarea rows={3} maxLength={2000} {...f.bind("notes")} />
          </Field>
        </div>
      </FormSection>
    </FormPage>
  );
}
