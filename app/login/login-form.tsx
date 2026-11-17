"use client";
import { useState } from "react";
import { Button, Field, FormError, Input } from "@/components/client/form";
import { api } from "@/components/client/api";

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api<{ mustChangePassword: boolean }>("/api/auth/login", "POST", { email, password });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      return;
    }
    window.location.href = res.data.mustChangePassword ? "/change-password" : next;
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={error} />
      <Field label="Email" required>
        <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </Field>
      <Field label="Password" required>
        <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      <Button type="submit" loading={busy} className="w-full py-2.5">
        Sign in
      </Button>
    </form>
  );
}
