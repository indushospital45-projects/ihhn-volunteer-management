"use client";
import { Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { useForm } from "@/components/client/use-form";

// ---------------- Main chapter ----------------
export interface ChapterInitial {
  id?: string;
  name: string;
  description: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  established_year: number | null;
}

export function ChapterForm({
  initial,
  returnTo,
}: {
  initial?: Partial<ChapterInitial>;
  returnTo: string | null;
}) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    website: initial?.website ?? "",
    established_year: initial?.established_year ? String(initial.established_year) : "",
  });
  async function save() {
    const res = await f.submit<{ id: string }>(edit ? `/api/chapters/${initial!.id}` : "/api/chapters", edit ? "PATCH" : "POST");
    if (!res.ok) return;
    done(edit ? "Affiliation updated" : "Affiliation created", returnTo, `/chapters/${edit ? initial!.id : res.data.id}`);
  }
  return (
    <FormPage cancelHref={returnTo ?? (edit ? `/chapters/${initial!.id}` : "/chapters")} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create affiliation"}>
      <FormError message={f.formError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Affiliation name" required error={f.errors.name}><Input placeholder="e.g. Friends of Indus Hospital - US" {...f.bind("name")} /></Field>
        <Field label="Email" error={f.errors.email}><Input type="email" {...f.bind("email")} /></Field>
        <Field label="Phone" error={f.errors.phone}><Input {...f.bind("phone")} /></Field>
        <Field label="Website / social media" error={f.errors.website}><Input {...f.bind("website")} /></Field>
        <Field label="Year established" error={f.errors.established_year}><Input inputMode="numeric" maxLength={4} {...f.bind("established_year")} /></Field>
      </div>
      <Field label="Description" error={f.errors.description}><Textarea rows={4} {...f.bind("description")} /></Field>
    </FormPage>
  );
}

// ---------------- Sub-chapter ----------------
export interface SubChapterInitial {
  id?: string;
  chapter_id: string;
  name: string;
  country: string | null;
  city: string | null;
  region: string | null;
  whatsapp_group_link: string | null;
  description: string | null;
  email: string | null;
  phone: string | null;
  established_year: number | null;
}

export function SubChapterForm({
  initial,
  chapters,
  fixedChapter,
  returnTo,
}: {
  initial?: Partial<SubChapterInitial>;
  chapters: { id: string; name: string }[];
  fixedChapter?: boolean;
  returnTo: string | null;
}) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    chapter_id: initial?.chapter_id ?? (chapters.length === 1 ? chapters[0].id : ""),
    name: initial?.name ?? "",
    country: initial?.country ?? "",
    city: initial?.city ?? "",
    region: initial?.region ?? "",
    whatsapp_group_link: initial?.whatsapp_group_link ?? "",
    description: initial?.description ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    established_year: initial?.established_year ? String(initial.established_year) : "",
  });
  async function save() {
    const body: Record<string, unknown> = { ...f.values };
    if (edit && fixedChapter) delete body.chapter_id;
    const res = await f.submit<{ id: string }>(edit ? `/api/sub-chapters/${initial!.id}` : "/api/sub-chapters", edit ? "PATCH" : "POST", body);
    if (!res.ok) return;
    done(edit ? "Chapter updated" : "Chapter created", returnTo, `/sub-chapters/${edit ? initial!.id : res.data.id}`);
  }
  const cancel = returnTo ?? (edit ? `/sub-chapters/${initial!.id}` : initial?.chapter_id ? `/chapters/${initial.chapter_id}?tab=sub-chapters` : "/chapters");
  return (
    <FormPage cancelHref={cancel} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create chapter"}>
      <FormError message={f.formError} />
      <Field label="Affiliation" required error={f.errors.chapter_id} hint={edit && !fixedChapter ? "Moving a chapter also moves its volunteers, tasks and management records." : undefined}>
        <Select {...f.bind("chapter_id")} disabled={fixedChapter}>
          <option value="">Select an affiliation…</option>
          {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Chapter name" required error={f.errors.name}><Input placeholder="e.g. Seattle" {...f.bind("name")} /></Field>
        <Field label="Country" error={f.errors.country}><Input autoComplete="country-name" {...f.bind("country")} /></Field>
        <Field label="City" error={f.errors.city}><Input {...f.bind("city")} /></Field>
        <Field label="Region" error={f.errors.region} hint="e.g. Pacific Northwest, Ontario"><Input {...f.bind("region")} /></Field>
        <Field label="WhatsApp group link" error={f.errors.whatsapp_group_link} hint="Must start with https://, e.g. https://chat.whatsapp.com/…">
          <Input type="url" inputMode="url" placeholder="https://chat.whatsapp.com/…" {...f.bind("whatsapp_group_link")} />
        </Field>
        <Field label="Email" error={f.errors.email}><Input type="email" {...f.bind("email")} /></Field>
        <Field label="Phone" error={f.errors.phone}><Input {...f.bind("phone")} /></Field>
        <Field label="Year started" error={f.errors.established_year}><Input inputMode="numeric" maxLength={4} {...f.bind("established_year")} /></Field>
      </div>
      <Field label="Description" error={f.errors.description}><Textarea rows={4} {...f.bind("description")} /></Field>
    </FormPage>
  );
}
