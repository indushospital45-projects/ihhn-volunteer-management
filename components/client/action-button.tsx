"use client";
import { useState, type ReactNode } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "./form";
import { Modal } from "./modal";
import { api } from "./api";
import { useToast } from "./toast";

/** Button that (optionally) confirms, calls an API endpoint, then refreshes the page. */
export function ActionButton({
  url,
  method = "PATCH",
  body,
  label,
  confirm,
  success = "Saved",
  variant = "secondary",
  size,
  redirectTo,
  disabled,
  className,
}: {
  url: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  label: ReactNode;
  confirm?: { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean };
  success?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  redirectTo?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();

  async function run() {
    setBusy(true);
    const res = await api(url, method, body ?? {});
    setBusy(false);
    setOpen(false);
    if (!res.ok) return toast(res.error, "error");
    toast(success);
    if (redirectTo) router.push(redirectTo);
    router.refresh();
  }

  return (
    <>
      <Button variant={variant} size={size} className={className} loading={busy && !confirm} disabled={disabled} onClick={() => (confirm ? setOpen(true) : run())}>
        {label}
      </Button>
      {confirm && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={confirm.title}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant={confirm.danger ? "danger" : "primary"} loading={busy} onClick={run}>
                {confirm.confirmLabel ?? "Confirm"}
              </Button>
            </>
          }
        >
          <div className="text-sm text-slate-700">{confirm.message}</div>
        </Modal>
      )}
    </>
  );
}

/**
 * Delete with confirmation. If the server refuses because other records depend on this one (409),
 * the dialog explains why and, when `deactivate` is given, offers to deactivate / archive instead.
 */
export function DeleteButton({
  url,
  what,
  name,
  redirectTo,
  deactivate,
  note,
  size = "sm",
  iconOnly,
}: {
  url: string;
  /** Record type in lower case, e.g. "volunteer". */
  what: string;
  /** Record name shown in the dialog. */
  name: string;
  redirectTo?: string;
  deactivate?: { url: string; body: unknown; label?: string; success?: string };
  note?: ReactNode;
  size?: "sm" | "md";
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"delete" | "deactivate" | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const router = useRouter();
  const toast = useToast();
  const title = what.charAt(0).toUpperCase() + what.slice(1);

  function close() {
    setOpen(false);
    setBlocked(null);
  }
  function done(message: string, leave: boolean) {
    toast(message);
    close();
    if (leave && redirectTo) router.push(redirectTo);
    router.refresh();
  }
  async function remove() {
    setBusy("delete");
    const res = await api(url, "DELETE");
    setBusy(null);
    if (res.ok) return done(`${title} deleted`, true);
    if (res.status === 409) return setBlocked(res.error);
    close();
    toast(res.error, "error");
  }
  async function runDeactivate() {
    if (!deactivate) return;
    setBusy("deactivate");
    const res = await api(deactivate.url, "PATCH", deactivate.body);
    setBusy(null);
    if (!res.ok) return toast(res.error, "error");
    done(deactivate.success ?? `${title} deactivated`, false);
  }

  return (
    <>
      <Button variant="ghost" size={size} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" aria-label={`Delete ${name}`} onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4" />
        {!iconOnly && "Delete"}
      </Button>
      <Modal
        open={open}
        onClose={close}
        title={blocked ? `${title} cannot be deleted` : `Delete ${what}?`}
        footer={
          blocked ? (
            <>
              <Button variant="secondary" onClick={close}>Close</Button>
              {deactivate && (
                <Button loading={busy === "deactivate"} onClick={runDeactivate}>{deactivate.label ?? "Deactivate instead"}</Button>
              )}
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={close}>Cancel</Button>
              <Button variant="danger" loading={busy === "delete"} onClick={remove}><Trash2 className="h-4 w-4" /> Delete permanently</Button>
            </>
          )
        }
      >
        {blocked ? (
          <div className="space-y-3 text-sm text-slate-700">
            <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <p>{blocked}</p>
            </div>
            {deactivate && <p>Deactivating keeps <b>{name}</b> and all of its history, but hides it from lists and forms.</p>}
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-700">
            <p>
              <b>{name}</b> will be permanently deleted. This cannot be undone.
            </p>
            {note && <p className="text-slate-500">{note}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
