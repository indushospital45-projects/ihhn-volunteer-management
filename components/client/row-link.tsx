"use client";
import { useRouter } from "next/navigation";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { cn } from "@/components/ui";

const INTERACTIVE = "a, button, input, select, textarea, label, summary, [role='dialog'], [data-no-row-link]";

/** Table row that opens `href` when clicked; links, buttons and dialogs inside it keep working. */
export function RowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  function open(e: MouseEvent<HTMLTableRowElement>) {
    if ((e.target as HTMLElement).closest(INTERACTIVE) || window.getSelection()?.toString()) return;
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
    else router.push(href);
  }
  function onKey(e: KeyboardEvent<HTMLTableRowElement>) {
    if (e.key === "Enter" && e.target === e.currentTarget) router.push(href);
  }
  return (
    <tr tabIndex={0} onClick={open} onKeyDown={onKey} className={cn("row-link", className)}>
      {children}
    </tr>
  );
}
