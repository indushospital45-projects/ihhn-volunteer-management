"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, FormError, Input, Select } from "@/components/client/form";
import { Modal } from "@/components/client/modal";
import { useToast } from "@/components/client/toast";
import { api } from "@/components/client/api";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/permissions";

interface Units {
  chapters: { id: string; name: string }[];
  subChapters: { id: string; name: string; chapter_id: string }[];
}
export interface UserInitial {
  id: string;
  email: string;
  name: string;
  role: Role;
  is_active: boolean;
  chapter_ids: string[];
  sub_chapter_ids: string[];
}

const ROLE_HELP: Record<Role, string> = {
  super_admin: "Full access including other Super Admins.",
  global_admin: "Manages all chapters, data, programs, settings and users (except Super Admins).",
  chapter_lead: "Manages the selected main chapter(s) and all their sub-chapters.",
  sub_chapter_lead: "Manages only the selected sub-chapter(s).",
  viewer: "Read-only. Leave scope empty to view everything, or limit to chapters / sub-chapters.",
};

function TempPasswordNotice({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  return (
    <div className="space-y-3 text-sm">
      <p>Share these sign-in details with the user through a secure channel. The password is shown only once and must be changed at first sign-in.</p>
      <div className="rounded-lg bg-slate-100 p-3 font-mono text-sm">
        <div>Email: {email}</div>
        <div>Temporary password: <b>{password}</b></div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(`Email: ${email}\nTemporary password: ${password}`)}>Copy</Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </div>
  );
}

export function UserForm({ initial, units, canCreateSuper, isSelf, returnTo }: { initial?: UserInitial; units: Units; canCreateSuper: boolean; isSelf?: boolean; returnTo: string | null }) {
  const edit = !!initial;
  const [email, setEmail] = useState(initial?.email ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [role, setRole] = useState<Role>(initial?.role ?? "viewer");
  const [chapterIds, setChapterIds] = useState<string[]>(initial?.chapter_ids ?? []);
  const [subIds, setSubIds] = useState<string[]>(initial?.sub_chapter_ids ?? []);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<string | null>(null);
  const router = useRouter();
  const done = useAfterSave();
  const back = returnTo ?? "/users";

  const showChapters = role === "chapter_lead" || role === "viewer";
  const showSubs = role === "sub_chapter_lead" || role === "viewer";
  const roles = ROLES.filter((r) => canCreateSuper || r !== "super_admin");

  async function save() {
    setBusy(true);
    setError(null);
    const body = {
      ...(edit ? {} : { email }),
      name,
      ...(isSelf ? {} : { role }),
      chapter_ids: showChapters ? chapterIds : [],
      sub_chapter_ids: showSubs ? subIds : [],
    };
    const res = await api<{ tempPassword?: string | null }>(edit ? `/api/users/${initial!.id}` : "/api/users", edit ? "PATCH" : "POST", body);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setFieldErrors(res.fieldErrors ?? {});
      return;
    }
    // A new account's one-time password must be shown before leaving the page.
    if (!edit && res.data.tempPassword) {
      setTemp(res.data.tempPassword);
      router.refresh();
      return;
    }
    done("User updated", returnTo, "/users");
  }

  if (temp) {
    return (
      <div className="max-w-3xl rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
        <h2 className="mb-3 font-display text-lg font-semibold text-slate-900">User created</h2>
        <TempPasswordNotice email={email} password={temp} onClose={() => { router.push(back); router.refresh(); }} />
      </div>
    );
  }

  return (
    <FormPage cancelHref={back} busy={busy} onSave={save} saveLabel={edit ? "Save changes" : "Create user"}>
      <FormError message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={fieldErrors.name}><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Email" required error={fieldErrors.email} hint={edit ? "The sign-in email cannot be changed." : undefined}><Input type="email" value={email} disabled={edit} onChange={(e) => setEmail(e.target.value)} /></Field>
      </div>
      <Field label="Role" required hint={isSelf ? "You cannot change your own role." : ROLE_HELP[role]}>
        <Select value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as Role)}>
          {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </Select>
      </Field>
      {showChapters && (
        <Field label={role === "viewer" ? "Limit to main chapters (optional)" : "Main chapters"} required={role === "chapter_lead"} error={fieldErrors.chapter_ids}>
          <div className="grid max-h-72 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            {units.chapters.map((c) => (
              <label key={c.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-slate-50">
                <input type="checkbox" className="h-4 w-4" checked={chapterIds.includes(c.id)} onChange={(e) => setChapterIds((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id)))} />
                {c.name}
              </label>
            ))}
          </div>
        </Field>
      )}
      {showSubs && (
        <Field label={role === "viewer" ? "Limit to sub-chapters (optional)" : "Sub-chapters"} required={role === "sub_chapter_lead"} error={fieldErrors.sub_chapter_ids}>
          <div className="grid max-h-72 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            {units.subChapters.map((s) => (
              <label key={s.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-slate-50">
                <input type="checkbox" className="h-4 w-4" checked={subIds.includes(s.id)} onChange={(e) => setSubIds((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((x) => x !== s.id)))} />
                {s.name} <span className="text-xs text-slate-400">{units.chapters.find((c) => c.id === s.chapter_id)?.name}</span>
              </label>
            ))}
          </div>
        </Field>
      )}
    </FormPage>
  );
}

export function ResetPasswordButton({ id, email }: { id: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<string | null>(null);
  const toast = useToast();
  async function reset() {
    setBusy(true);
    const res = await api<{ tempPassword: string | null }>(`/api/users/${id}`, "PATCH", { reset_password: true });
    setBusy(false);
    if (!res.ok) return toast(res.error, "error");
    setTemp(res.data.tempPassword);
  }
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>Reset password</Button>
      <Modal
        open={open}
        onClose={() => { setOpen(false); setTemp(null); }}
        title="Reset password"
        footer={temp ? undefined : (<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" loading={busy} onClick={reset}>Reset password</Button></>)}
      >
        {temp ? (
          <TempPasswordNotice email={email} password={temp} onClose={() => { setOpen(false); setTemp(null); }} />
        ) : (
          <p className="text-sm text-slate-700">A new temporary password will be generated for <b>{email}</b>. They will be signed out everywhere and must choose a new password at next sign-in.</p>
        )}
      </Modal>
    </>
  );
}
