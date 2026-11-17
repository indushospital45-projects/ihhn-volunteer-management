"use client";
import { useState } from "react";
import { Button, Field, FormError, Input } from "./form";
import { api } from "./api";
import { useToast } from "./toast";

export function ChangePasswordForm({ redirectTo }: { redirectTo?: string }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (next !== confirm) return setError("The new passwords do not match.");
    setBusy(true);
    const res = await api("/api/auth/change-password", "POST", { current_password: current, new_password: next });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast("Password changed");
    setCurrent("");
    setNext("");
    setConfirm("");
    if (redirectTo) window.location.href = redirectTo;
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Current password" required>
        <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" required hint="At least 10 characters with upper-case, lower-case letters and a number.">
        <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="Confirm new password" required>
        <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy}>
        Change password
      </Button>
    </form>
  );
}
