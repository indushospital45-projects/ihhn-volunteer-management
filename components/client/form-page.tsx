"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "./form";
import { useToast } from "./toast";

/** Shared shell for full-page forms: a card with the fields and a sticky Save / Cancel bar. */
export function FormPage({
  children,
  cancelHref,
  busy,
  onSave,
  saveLabel = "Save",
}: {
  children: ReactNode;
  cancelHref: string;
  busy: boolean;
  onSave: () => void;
  saveLabel?: string;
}) {
  return (
    <form
      noValidate
      className="max-w-3xl rounded-2xl border border-slate-200/80 bg-white shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="space-y-6 p-5 sm:p-7">{children}</div>
      <div className="sticky bottom-0 flex flex-col-reverse gap-2 rounded-b-2xl border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur sm:flex-row sm:justify-end sm:px-7">
        <Link href={cancelHref} className="btn btn-ghost rounded-xl px-3.5 py-2 text-sm text-slate-600 hover:bg-slate-100">
          Cancel
        </Link>
        <Button type="submit" loading={busy}>{saveLabel}</Button>
      </div>
    </form>
  );
}

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
      {children}
    </section>
  );
}

/** After a successful save: toast, then go back to `returnTo` (if given) or the record's page. */
export function useAfterSave() {
  const router = useRouter();
  const toast = useToast();
  return (message: string, returnTo: string | null | undefined, fallback: string) => {
    toast(message);
    router.push(returnTo || fallback);
    router.refresh();
  };
}
