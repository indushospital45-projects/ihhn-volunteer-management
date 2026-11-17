"use client";
import { Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { FormPage, FormSection, useAfterSave } from "@/components/client/form-page";
import { useForm } from "@/components/client/use-form";

export const BOARD_POSITIONS = ["Chair", "Vice Chair", "President", "Treasurer", "Secretary", "Trustee", "Director", "Board Member", "Advisor", "Founder"];

export interface BoardMemberInitial {
  id?: string;
  chapter_id: string;
  full_name: string;
  position: string;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  city: string | null;
  profession: string | null;
  organization: string | null;
  linkedin_url: string | null;
  bio: string | null;
  expertise: string | null;
  term_start: string | null;
  term_end: string | null;
  status: string;
  sort_order: number;
  notes: string | null;
}

export function BoardMemberForm({ chapterId, initial, returnTo }: { chapterId: string; initial?: BoardMemberInitial; returnTo: string | null }) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    chapter_id: initial?.chapter_id ?? chapterId,
    full_name: initial?.full_name ?? "",
    position: initial?.position ?? "",
    email: initial?.email ?? "",
    phone_code: initial?.phone_code ?? "",
    phone: initial?.phone ?? "",
    city: initial?.city ?? "",
    profession: initial?.profession ?? "",
    organization: initial?.organization ?? "",
    linkedin_url: initial?.linkedin_url ?? "",
    bio: initial?.bio ?? "",
    expertise: initial?.expertise ?? "",
    term_start: initial?.term_start ?? "",
    term_end: initial?.term_end ?? "",
    status: initial?.status ?? "active",
    sort_order: String(initial?.sort_order ?? 100),
    notes: initial?.notes ?? "",
  });

  async function save() {
    const res = await f.submit<{ id: string }>(edit ? `/api/board-members/${initial!.id}` : "/api/board-members", edit ? "PATCH" : "POST");
    if (!res.ok) return;
    done(edit ? "Board member updated" : "Board member added", returnTo, `/board-members/${edit ? initial!.id : res.data.id}`);
  }

  const cancel = returnTo ?? (edit ? `/board-members/${initial!.id}` : `/chapters/${chapterId}?tab=board`);
  return (
    <FormPage cancelHref={cancel} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Add board member"}>
      <FormError message={f.formError} />
      <FormSection title="Board role">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={f.errors.full_name}><Input {...f.bind("full_name")} /></Field>
          <Field label="Position" required error={f.errors.position} hint="Pick a suggestion or type your own title.">
            <Input list="board-positions" placeholder="e.g. Chair" {...f.bind("position")} />
          </Field>
          <Field label="Term start" error={f.errors.term_start}><Input type="date" {...f.bind("term_start")} /></Field>
          <Field label="Term end" error={f.errors.term_end} hint="Leave empty if the term is ongoing."><Input type="date" {...f.bind("term_end")} /></Field>
          <Field label="Status" error={f.errors.status}>
            <Select {...f.bind("status")}>
              <option value="active">Current board member</option>
              <option value="former">Former board member</option>
            </Select>
          </Field>
          <Field label="Display order" hint="Lower numbers are shown first, e.g. Chair = 10." error={f.errors.sort_order}><Input inputMode="numeric" {...f.bind("sort_order")} /></Field>
        </div>
        <datalist id="board-positions">{BOARD_POSITIONS.map((p) => <option key={p} value={p} />)}</datalist>
      </FormSection>

      <FormSection title="Contact">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Email" error={f.errors.email}><Input type="email" {...f.bind("email")} /></Field>
          <div className="grid grid-cols-[90px_1fr] gap-2">
            <Field label="Code" error={f.errors.phone_code}><Input placeholder="+1" {...f.bind("phone_code")} /></Field>
            <Field label="Phone / WhatsApp" error={f.errors.phone}><Input inputMode="tel" {...f.bind("phone")} /></Field>
          </div>
          <Field label="City" error={f.errors.city}><Input {...f.bind("city")} /></Field>
          <Field label="LinkedIn / website" error={f.errors.linkedin_url}><Input type="url" placeholder="https://" {...f.bind("linkedin_url")} /></Field>
        </div>
      </FormSection>

      <FormSection title="Professional profile">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Profession / title" error={f.errors.profession}><Input placeholder="e.g. Cardiologist" {...f.bind("profession")} /></Field>
          <Field label="Organisation / employer" error={f.errors.organization}><Input {...f.bind("organization")} /></Field>
        </div>
        <Field label="Areas of expertise" error={f.errors.expertise} hint="e.g. Fundraising, governance, healthcare policy"><Input {...f.bind("expertise")} /></Field>
        <Field label="Biography" error={f.errors.bio}><Textarea rows={5} {...f.bind("bio")} /></Field>
        <Field label="Internal notes" hint="Not shown to read-only users." error={f.errors.notes}><Textarea rows={3} {...f.bind("notes")} /></Field>
      </FormSection>
    </FormPage>
  );
}
