"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { cn } from "@/components/ui";

/**
 * Link to an edit / create page that remembers where the user came from (?returnTo=current page),
 * so saving or cancelling brings them back here.
 */
export function EditLink({
  href,
  label = "Edit",
  iconOnly,
  create,
  variant,
  size = "sm",
}: {
  href: string;
  label?: string;
  iconOnly?: boolean;
  /** "Add …" button (primary, plus icon) instead of an edit button. */
  create?: boolean;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  const pathname = usePathname();
  const search = useSearchParams()?.toString();
  const here = pathname + (search ? `?${search}` : "");
  const target = `${href}${href.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(here)}`;
  const v = variant ?? (iconOnly ? "ghost" : create ? "primary" : "secondary");
  const Icon = create ? Plus : Pencil;
  return (
    <Link
      href={target}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={cn(
        "btn",
        size === "sm" ? "rounded-lg px-2.5 py-1.5 text-xs" : "rounded-xl px-3.5 py-2 text-sm",
        v === "primary" && "bg-brand-600 text-white shadow-brand-600/25 hover:bg-brand-700",
        v === "secondary" && "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
        v === "ghost" && "btn-ghost text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      )}
    >
      <Icon className="h-4 w-4" />
      {!iconOnly && label}
    </Link>
  );
}
