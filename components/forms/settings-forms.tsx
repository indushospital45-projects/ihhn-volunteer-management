"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Plus, Trash2 } from "lucide-react";
import { Button, Field, FormError, Input, Select } from "@/components/client/form";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { api } from "@/components/client/api";
import { ROLE_LEVELS, ROLE_LEVEL_LABELS, type AgeGroup } from "@/lib/constants";

export function AgeGroupsForm({ initial }: { initial: AgeGroup[] }) {
  const [groups, setGroups] = useState(initial.map((g) => ({ label: g.label, min: String(g.min), max: g.max === null ? "" : String(g.max) })));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  async function save() {
    setBusy(true);
    setError(null);
    const res = await api("/api/settings/age-groups", "PUT", { groups });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast("Age groups saved");
    router.refresh();
  }
  return (
    <div className="space-y-3">
      <FormError message={error} />
      <div className="space-y-2">
        {groups.map((g, i) => (
          <div key={i} className="grid grid-cols-[1fr_90px_90px_40px] items-end gap-2">
            <Field label={i === 0 ? "Label" : ""}><Input value={g.label} onChange={(e) => setGroups((gs) => gs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></Field>
            <Field label={i === 0 ? "From age" : ""}><Input inputMode="numeric" value={g.min} onChange={(e) => setGroups((gs) => gs.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)))} /></Field>
            <Field label={i === 0 ? "To age" : ""}><Input inputMode="numeric" placeholder="open" value={g.max} onChange={(e) => setGroups((gs) => gs.map((x, j) => (j === i ? { ...x, max: e.target.value } : x)))} /></Field>
            <Button variant="ghost" aria-label="Remove" onClick={() => setGroups((gs) => gs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">Leave “To age” empty for the oldest, open-ended group (e.g. 55+). Groups must not overlap.</p>
      <div className="flex justify-between">
        <Button variant="secondary" onClick={() => setGroups((gs) => [...gs, { label: "", min: "", max: "" }])}><Plus className="h-4 w-4" /> Add group</Button>
        <Button loading={busy} onClick={save}>Save age groups</Button>
      </div>
    </div>
  );
}

const LOGO_MAX_BYTES = 1024 * 1024;

export function LogoForm({ current }: { current: string | null }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const toast = useToast();
  const router = useRouter();

  function choose(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return setError("Choose a PNG, JPG or WebP image.");
    if (file.size > LOGO_MAX_BYTES) return setError("The logo must be 1 MB or smaller.");
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result));
    reader.readAsDataURL(file);
  }
  async function save() {
    if (!preview) return;
    setBusy("save");
    const res = await api("/api/settings/logo", "PUT", { data: preview });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    toast("Logo saved");
    setPreview(null);
    router.refresh();
  }
  async function remove() {
    setBusy("remove");
    const res = await api("/api/settings/logo", "DELETE");
    setBusy(null);
    if (!res.ok) return setError(res.error);
    toast("Logo removed");
    router.refresh();
  }

  const shown = preview ?? current;
  return (
    <div className="space-y-4">
      <FormError message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Light background</p>
          <div className="flex h-28 items-center justify-center rounded-xl border border-slate-200 bg-white p-4">
            {shown ? <img src={shown} alt="Logo preview" className="max-h-full max-w-full object-contain" /> : <span className="text-sm text-slate-400">No logo uploaded</span>}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Sidebar</p>
          <div className="flex h-28 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4">
            {shown ? <img src={shown} alt="" className="max-h-12 max-w-[200px] object-contain" /> : <span className="text-sm text-slate-400">Default title is shown</span>}
          </div>
        </div>
      </div>
      <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 px-4 py-6 text-center transition hover:border-brand-400 hover:bg-brand-50/40">
        <ImageUp className="h-6 w-6 text-brand-600" />
        <span className="text-sm font-medium text-slate-700">Choose an image</span>
        <span className="text-xs text-slate-500">PNG, JPG or WebP, up to 1 MB. A wide logo with a transparent background looks best.</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
      </label>
      <div className="flex flex-wrap justify-between gap-2">
        {current && !preview ? (
          <Button variant="secondary" loading={busy === "remove"} onClick={remove}><Trash2 className="h-4 w-4" /> Remove logo</Button>
        ) : preview ? (
          <Button variant="secondary" onClick={() => setPreview(null)}>Cancel</Button>
        ) : <span />}
        <Button loading={busy === "save"} disabled={!preview} onClick={save}>Save logo</Button>
      </div>
    </div>
  );
}

export interface RoleRow {
  id?: string;
  name: string;
  level: string;
  max_active_per_unit: number | null;
  sort_order: number;
}

export function RoleForm({ initial, returnTo }: { initial?: RoleRow; returnTo: string | null }) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    name: initial?.name ?? "",
    level: initial?.level ?? "sub_chapter",
    max_active_per_unit: initial?.max_active_per_unit ? String(initial.max_active_per_unit) : "",
    sort_order: String(initial?.sort_order ?? 100),
  });
  async function save() {
    const res = await f.submit(edit ? `/api/leadership-roles/${initial!.id}` : "/api/leadership-roles", edit ? "PATCH" : "POST");
    if (!res.ok) return;
    done(edit ? "Role updated" : "Role created", returnTo, "/settings?tab=roles");
  }
  return (
    <FormPage cancelHref={returnTo ?? "/settings?tab=roles"} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Create role"}>
      <FormError message={f.formError} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Role name" required error={f.errors.name}><Input {...f.bind("name")} /></Field>
        <Field label="Applies to" error={f.errors.level}>
          <Select {...f.bind("level")}>{ROLE_LEVELS.map((l) => <option key={l} value={l}>{ROLE_LEVEL_LABELS[l]}</option>)}</Select>
        </Field>
        <Field label="Max active per unit" hint="Empty = no limit. Use 1 for a single lead." error={f.errors.max_active_per_unit}><Input inputMode="numeric" {...f.bind("max_active_per_unit")} /></Field>
        <Field label="Display order" hint="Lower numbers are listed first." error={f.errors.sort_order}><Input inputMode="numeric" {...f.bind("sort_order")} /></Field>
      </div>
    </FormPage>
  );
}
