"use client";
import { useState, type ChangeEvent } from "react";
import { api } from "./api";

type Method = "POST" | "PATCH" | "PUT";

export function useForm<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function bind(key: keyof T & string) {
    return {
      name: key,
      value: (values[key] ?? "") as string,
      invalid: !!errors[key],
      onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const v = e.target.value;
        setValues((s) => ({ ...s, [key]: v }));
        if (errors[key]) setErrors((er) => ({ ...er, [key]: "" }));
      },
    };
  }

  function setValue<K extends keyof T>(key: K, value: T[K]) {
    setValues((s) => ({ ...s, [key]: value }));
  }

  async function submit<R = unknown>(url: string, method: Method, body: unknown = values): Promise<{ ok: true; data: R } | { ok: false; data?: unknown }> {
    setBusy(true);
    setFormError(null);
    setErrors({});
    const res = await api<R>(url, method, body);
    setBusy(false);
    if (!res.ok) {
      setFormError(res.error);
      setErrors(res.fieldErrors ?? {});
      return { ok: false };
    }
    return { ok: true, data: res.data };
  }

  function reset(next: T = initial) {
    setValues(next);
    setErrors({});
    setFormError(null);
  }

  return { values, setValues, setValue, errors, setErrors, formError, setFormError, busy, setBusy, bind, submit, reset };
}
