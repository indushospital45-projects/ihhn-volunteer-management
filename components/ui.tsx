// Presentational building blocks (usable from server and client components).
import Link from "next/link";
import clsx from "clsx";
import type { ReactNode } from "react";
import { LayoutGrid, List } from "lucide-react";

export function cn(...args: Parameters<typeof clsx>) {
  return clsx(...args);
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  return (
    <div className="mb-6">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-slate-500">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden className="text-slate-300">/</span>}
              {b.href ? (
                <Link href={b.href} className="rounded hover:text-brand-700 hover:underline">
                  {b.label}
                </Link>
              ) : (
                <span className="font-medium text-slate-700">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ children, className, title, actions }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-slate-200/80 bg-white shadow-card", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 px-5 pb-1 pt-4">
          {title && <h2 className="font-display text-[15px] font-semibold text-slate-900">{title}</h2>}
          {actions}
        </div>
      )}
      <div className="p-5 pt-3">{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, tone = "default", href }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "default" | "warn" | "good"; href?: string }) {
  const body = (
    <div
      className={cn(
        "relative h-full overflow-hidden rounded-2xl border bg-white p-4 shadow-card",
        tone === "warn" ? "border-amber-200" : tone === "good" ? "border-emerald-200" : "border-slate-200/80",
        href && "card-lift",
      )}
    >
      <span
        aria-hidden
        className={cn("absolute inset-x-0 top-0 h-0.5", tone === "warn" ? "bg-amber-400" : tone === "good" ? "bg-emerald-400" : "bg-gradient-to-r from-brand-500 to-brand-300")}
      />
      <p className="text-[12.5px] font-medium text-slate-500">{label}</p>
      <p className={cn("mt-1.5 font-display text-[26px] font-bold leading-none tracking-tight tabular-nums", tone === "warn" ? "text-amber-600" : tone === "good" ? "text-emerald-600" : "text-slate-900")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2">
      {body}
    </Link>
  ) : (
    body
  );
}

const BADGE_TONES = {
  gray: "bg-slate-100 text-slate-600 ring-slate-500/10",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  orange: "bg-amber-50 text-amber-700 ring-amber-600/15",
  red: "bg-rose-50 text-rose-700 ring-rose-600/15",
  blue: "bg-brand-50 text-brand-700 ring-brand-600/15",
  purple: "bg-violet-50 text-violet-700 ring-violet-600/15",
  teal: "bg-teal-50 text-teal-700 ring-teal-600/20",
} as const;

/** A program's duration: "3 months" / "6 months" / "12 months". */
export function DurationBadge({ months }: { months: number }) {
  return <Badge tone="purple">{months} month{months === 1 ? "" : "s"}</Badge>;
}

/** Work-area badges (teal). Shows the first `max` and a "+n" badge for the rest. */
export function WorkAreaBadges({ areas, max, empty }: { areas: { id: string; name: string; is_active?: boolean }[]; max?: number; empty?: ReactNode }) {
  if (!areas.length) return <>{empty ?? null}</>;
  const shown = max ? areas.slice(0, max) : areas;
  const rest = areas.length - shown.length;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {shown.map((a) => (
        <span key={a.id} title={a.is_active === false ? "Deactivated work area" : undefined}>
          <Badge tone="teal">{a.name}{a.is_active === false ? " (inactive)" : ""}</Badge>
        </span>
      ))}
      {rest > 0 && <span title={areas.slice(shown.length).map((a) => a.name).join(", ")}><Badge>+{rest}</Badge></span>}
    </span>
  );
}

/** Thin horizontal progress bar with the percentage. */
export function ProgressBar({ value, tone = "brand", showLabel = true }: { value: number; tone?: "brand" | "good" | "warn" | "bad"; showLabel?: boolean }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const bar = tone === "good" ? "bg-emerald-500" : tone === "warn" ? "bg-amber-500" : tone === "bad" ? "bg-rose-500" : "bg-brand-500";
  return (
    <span className="flex items-center gap-2" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <span className={cn("block h-full rounded-full transition-all", bar)} style={{ width: `${v}%` }} />
      </span>
      {showLabel && <span className="w-9 shrink-0 text-right text-xs tabular-nums text-slate-500">{v}%</span>}
    </span>
  );
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: keyof typeof BADGE_TONES }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", BADGE_TONES[tone])}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, keyof typeof BADGE_TONES]> = {
    active: ["Active", "green"],
    inactive: ["Inactive", "gray"],
    on_leave: ["On Leave", "orange"],
    ended: ["Ended", "gray"],
    completed: ["Completed", "green"],
    in_progress: ["In Progress", "blue"],
    not_started: ["Not Started", "gray"],
    todo: ["To Do", "gray"],
    blocked: ["Blocked", "red"],
    cancelled: ["Cancelled", "gray"],
    overdue: ["Overdue", "red"],
    planned: ["Planned", "purple"],
    paused: ["Paused", "orange"],
    skipped: ["Skipped", "gray"],
    low: ["Low", "gray"],
    medium: ["Medium", "blue"],
    high: ["High", "orange"],
    urgent: ["Urgent", "red"],
  };
  const [label, tone] = map[status] ?? [status, "gray"];
  return <Badge tone={tone}>{label}</Badge>;
}

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
      <p className="font-medium text-slate-700">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
      <table className="min-w-full divide-y divide-slate-200/80 text-sm [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-slate-50/80">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn("whitespace-nowrap bg-slate-50/80 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500", className)}>{children}</th>;
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-top text-slate-700", className)}>{children}</td>;
}

export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="text-xs font-medium text-slate-500">{it.label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-slate-800">{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  size = "md",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "btn",
        size === "sm" ? "rounded-lg px-2.5 py-1.5 text-xs" : "rounded-xl px-3.5 py-2 text-sm",
        variant === "primary" && "bg-brand-600 text-white shadow-brand-600/25 hover:bg-brand-700",
        variant === "secondary" && "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
        variant === "ghost" && "btn-ghost text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      )}
    >
      {children}
    </Link>
  );
}

/** Link-based tabs (state lives in the URL). */
/** `detail`: optional short text after the label, e.g. "Board 5 · Executive 8 · Non-Executive 14". */
export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number; detail?: string }[]; active: string }) {
  return (
    <div className="mb-5 overflow-x-auto">
      <nav className="inline-flex gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-card" aria-label="Tabs">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            scroll={false}
            aria-current={t.key === active ? "page" : undefined}
            className={cn(
              "tap whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium",
              t.key === active ? "bg-brand-600 text-white shadow-sm" : "text-slate-500 hover:-translate-y-px hover:bg-slate-100 hover:text-slate-800",
            )}
          >
            {t.label}
            {t.detail && <span className={cn("ml-1.5 text-xs font-normal", t.key === active ? "text-white/85" : "text-slate-400")}>{t.detail}</span>}
            {typeof t.count === "number" && <span className={cn("ml-1.5 rounded-full px-1.5 text-xs", t.key === active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>{t.count}</span>}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function Pagination({ page, pageSize, total, hrefFor }: { page: number; pageSize: number; total: number; hrefFor: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="mt-3 flex flex-col items-center justify-between gap-2 text-sm text-slate-600 sm:flex-row">
      <span>
        Showing {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Link className="tap rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:-translate-y-px hover:bg-slate-50" href={hrefFor(page - 1)}>
            Previous
          </Link>
        ) : (
          <span className="rounded-lg border border-slate-100 px-3 py-1.5 text-slate-300">Previous</span>
        )}
        <span className="px-2">
          Page {page} of {pages}
        </span>
        {page < pages ? (
          <Link className="tap rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:-translate-y-px hover:bg-slate-50" href={hrefFor(page + 1)}>
            Next
          </Link>
        ) : (
          <span className="rounded-lg border border-slate-100 px-3 py-1.5 text-slate-300">Next</span>
        )}
      </div>
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-500" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
      {label}
    </div>
  );
}

/** Grid / list switch; the choice lives in the URL (?view=list). */
export function ViewToggle({ view, gridHref, listHref }: { view: "grid" | "list"; gridHref: string; listHref: string }) {
  const item = (active: boolean) =>
    cn("tap inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold", active ? "bg-brand-600 text-white shadow-sm" : "text-slate-500 hover:-translate-y-px hover:bg-slate-100 hover:text-slate-800");
  return (
    <div className="inline-flex gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-card" role="group" aria-label="Layout">
      <Link href={gridHref} scroll={false} aria-current={view === "grid" ? "true" : undefined} className={item(view === "grid")}>
        <LayoutGrid className="h-3.5 w-3.5" /> Grid
      </Link>
      <Link href={listHref} scroll={false} aria-current={view === "list" ? "true" : undefined} className={item(view === "list")}>
        <List className="h-3.5 w-3.5" /> List
      </Link>
    </div>
  );
}

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

/**
 * Record card for grids. The whole card opens `href` (stretched link); `actions` stay clickable on top.
 */
export function RecordCard({
  href,
  title,
  subtitle,
  badge,
  meta,
  stats,
  actions,
  muted,
}: {
  href: string;
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  stats?: { label: string; value: ReactNode }[];
  actions?: ReactNode;
  muted?: boolean;
}) {
  return (
    <article className={cn("card-link relative flex flex-col rounded-2xl border border-slate-200/70 bg-white", muted && "opacity-75")}>
      <div className="flex-1 px-6 pb-5 pt-6">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-display text-base font-semibold leading-snug text-slate-900">
            <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
              {title}
            </Link>
          </h3>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {subtitle && <p className="mt-1 truncate text-[13px] text-slate-400">{subtitle}</p>}
        {meta && <div className="mt-4 text-sm text-slate-600">{meta}</div>}
      </div>
      {(stats?.length || actions) && (
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-3.5">
          {stats && stats.length > 0 ? (
            <dl className="flex min-w-0 flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-500">
              {stats.map((st) => (
                <div key={st.label} className="flex items-baseline gap-1.5 whitespace-nowrap">
                  <dd className="font-semibold tabular-nums text-slate-900">{st.value}</dd>
                  <dt>{st.label}</dt>
                </div>
              ))}
            </dl>
          ) : (
            <span />
          )}
          {actions && <div className="relative z-10 flex shrink-0 items-center gap-0.5">{actions}</div>}
        </div>
      )}
    </article>
  );
}

export function ActiveBadge({ active, inactiveLabel = "Inactive" }: { active: boolean; inactiveLabel?: string }) {
  return active ? <Badge tone="green">Active</Badge> : <Badge>{inactiveLabel}</Badge>;
}

// Initials avatars (no photos are stored). The tint is derived from the name so each person keeps the same colour.
const AVATAR_TINTS = [
  "from-brand-100 to-brand-200 text-brand-700",
  "from-sky-100 to-sky-200 text-sky-700",
  "from-teal-100 to-teal-200 text-teal-700",
  "from-indigo-100 to-indigo-200 text-indigo-700",
  "from-violet-100 to-violet-200 text-violet-700",
];
const AVATAR_SIZES = { sm: "h-9 w-9 text-sm", md: "h-14 w-14 text-lg", lg: "h-28 w-28 text-3xl" } as const;

export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}

export function Avatar({ name, size = "md", className }: { name: string; size?: keyof typeof AVATAR_SIZES; className?: string }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br font-display font-semibold",
        AVATAR_TINTS[hash % AVATAR_TINTS.length],
        AVATAR_SIZES[size],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
