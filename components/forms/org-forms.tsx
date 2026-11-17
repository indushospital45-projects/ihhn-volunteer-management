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
    done(edit ? "Chapter updated" : "Main chapter created", returnTo, `/chapters/${edit ? initial!.id : res.data.id}`);
  }
  return (
    <FormPage cancelHref={returnTo ?? (edit ? `/chapters/${initial!.id}` : "/chapters")} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create main chapter"}>
      <FormError message={f.formError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Main chapter name" required error={f.errors.name}><Input placeholder="e.g. Friends of Indus Hospital - US" {...f.bind("name")} /></Field>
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
  city: string | null;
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
    city: initial?.city ?? "",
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
    done(edit ? "Sub-chapter updated" : "Sub-chapter created", returnTo, `/sub-chapters/${edit ? initial!.id : res.data.id}`);
  }
  const cancel = returnTo ?? (edit ? `/sub-chapters/${initial!.id}` : initial?.chapter_id ? `/chapters/${initial.chapter_id}?tab=sub-chapters` : "/chapters");
  return (
    <FormPage cancelHref={cancel} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create sub-chapter"}>
      <FormError message={f.formError} />
      <Field label="Main chapter" required error={f.errors.chapter_id} hint={edit && !fixedChapter ? "Moving a sub-chapter also moves its volunteers, tasks and leadership records." : undefined}>
        <Select {...f.bind("chapter_id")} disabled={fixedChapter}>
          <option value="">Select a main chapter…</option>
          {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Sub-chapter name" required error={f.errors.name}><Input placeholder="e.g. Seattle" {...f.bind("name")} /></Field>
        <Field label="City" error={f.errors.city}><Input {...f.bind("city")} /></Field>
        <Field label="Email" error={f.errors.email}><Input type="email" {...f.bind("email")} /></Field>
        <Field label="Phone" error={f.errors.phone}><Input {...f.bind("phone")} /></Field>
        <Field label="Year started" error={f.errors.established_year}><Input inputMode="numeric" maxLength={4} {...f.bind("established_year")} /></Field>
      </div>
      <Field label="Description" error={f.errors.description}><Textarea rows={4} {...f.bind("description")} /></Field>
    </FormPage>
  );
}
