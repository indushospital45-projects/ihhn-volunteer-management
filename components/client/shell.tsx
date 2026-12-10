"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  TrendingUp,
  Building2,
  Landmark,
  CalendarDays,
  ClipboardList,
  Crown,
  FileSpreadsheet,
  HeartHandshake,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import clsx from "clsx";
import { api } from "./api";
import { Avatar } from "@/components/ui";
import { helpTopicForPath } from "@/lib/help-topics";

/** Help page for the current page (context help): /help?topic=volunteers from any Volunteers page. */
function helpHref(pathname: string): string {
  const topic = helpTopicForPath(pathname);
  return topic ? `/help?topic=${topic}#${topic}` : "/help";
}

const NAV: { href: string; label: string; icon: typeof LayoutDashboard; perm?: "users" | "write" }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  // Affiliations = table chapters, Chapters = table sub_chapters (URLs unchanged)
  { href: "/chapters", label: "Affiliations", icon: Landmark },
  { href: "/sub-chapters", label: "Chapters", icon: Building2 },
  { href: "/volunteers", label: "Volunteers", icon: Users },
  { href: "/management", label: "Management", icon: Crown },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/programs", label: "Programs", icon: Sparkles },
  { href: "/tasks", label: "Tasks & Activities", icon: ClipboardList },
  { href: "/reports", label: "Reports & Analytics", icon: TrendingUp },
  { href: "/import-export", label: "Import / Export", icon: FileSpreadsheet },
  { href: "/users", label: "User Management", icon: ShieldCheck, perm: "users" },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface SearchHit {
  type: string;
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
}

function GlobalSearch() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      const res = await api<{ results: SearchHit[] }>(`/api/search?q=${encodeURIComponent(term)}`);
      setLoading(false);
      if (res.ok) {
        setHits(res.data.results);
        setOpen(true);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={box} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => hits.length && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hits[0]) {
            router.push(hits[0].href);
            setOpen(false);
          }
        }}
        placeholder="Search volunteers, affiliations, tasks…"
        aria-label="Global search"
        className="w-full rounded-xl border border-transparent bg-slate-100/80 py-2.5 pl-10 pr-3 text-sm transition placeholder:text-slate-400 hover:bg-slate-100 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/15"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 max-h-96 overflow-y-auto rounded-xl border border-slate-200/80 bg-white p-1 shadow-xl shadow-slate-900/10">
          {loading && <p className="px-3 py-2 text-sm text-slate-500">Searching…</p>}
          {!loading && hits.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No matches</p>}
          {hits.map((h) => (
            <Link
              key={h.type + h.id}
              href={h.href}
              onClick={() => setOpen(false)}
              className="tap flex items-start gap-2 rounded-lg px-3 py-2 text-sm hover:bg-brand-50"
            >
              <span className="mt-0.5 rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700">{h.type}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-800">{h.title}</span>
                {h.subtitle && <span className="block truncate text-xs text-slate-500">{h.subtitle}</span>}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

interface Notice {
  id: string;
  title: string;
  detail: string;
  href: string;
  tone: "overdue" | "due";
  kind?: "task" | "plan";
}

function Notifications() {
  const [items, setItems] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ items: Notice[] }>("/api/notifications").then((r) => r.ok && setItems(r.data.items));
  }, [pathname]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="tap relative rounded-xl p-2.5 text-slate-500 hover:-translate-y-px hover:bg-slate-100 hover:text-slate-800"
        aria-label={`Notifications (${items.length})`}
      >
        <Bell className="h-5 w-5" />
        {items.length > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
            {items.length > 99 ? "99+" : items.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/10">
          <p className="border-b border-slate-100 px-4 py-3 font-display text-sm font-semibold text-slate-900">Task & plan alerts</p>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-4 py-4 text-sm text-slate-500">Nothing overdue, due this week or due this month in a program plan.</p>}
            {items.map((n) => (
              <Link key={n.id} href={n.href} onClick={() => setOpen(false)} className="tap block border-b border-slate-100 px-4 py-2.5 text-sm last:border-0 hover:bg-brand-50/60">
                <span className={clsx("mr-1 text-xs font-semibold uppercase", n.tone === "overdue" ? "text-rose-600" : "text-amber-600")}>
                  {n.tone === "overdue" ? "Overdue" : n.kind === "plan" ? "This month" : "Due soon"}
                </span>
                {n.kind === "plan" && <span className="mr-1 rounded bg-brand-50 px-1 py-px text-[10px] font-semibold uppercase text-brand-700">Plan</span>}
                <span className="font-medium text-slate-800">{n.title}</span>
                <span className="block text-xs text-slate-500">{n.detail}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AppShell({
  user,
  perms,
  logoUrl,
  children,
}: {
  user: { name: string; email: string; roleLabel: string };
  perms: { users: boolean; write: boolean };
  logoUrl: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMobileOpen(false), [pathname]);

  async function logout() {
    await api("/api/auth/logout", "POST", {});
    window.location.href = "/login";
  }

  const nav = NAV.filter((n) => !n.perm || perms[n.perm]);
  const sidebar = (
    <nav className="flex h-full flex-col border-r border-slate-200/80 bg-white">
      <Link href="/dashboard" className="flex h-16 shrink-0 items-center gap-3 rounded-xl px-5 transition hover:opacity-90">
        {logoUrl ? (
          <img src={logoUrl} alt="Organisation logo" className="max-h-10 max-w-[200px] object-contain" />
        ) : (
          <>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-lift">
              <HeartHandshake className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brand-600">IHHN International</span>
              <span className="block truncate font-display text-[15px] font-bold leading-tight text-slate-900">Volunteer Management</span>
            </span>
          </>
        )}
      </Link>
      <p className="px-6 pb-2 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">Menu</p>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {nav.map((n) => {
          const active = pathname === n.href || pathname.startsWith(n.href + "/");
          const Icon = n.icon;
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "tap group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
                  active ? "bg-brand-50 font-semibold text-brand-700" : "font-medium text-slate-600 hover:translate-x-0.5 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                {active && <span aria-hidden className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-brand-600" />}
                <Icon className={clsx("h-[18px] w-[18px] shrink-0", active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600")} />
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-slate-100 px-3 pt-2">
        <Link
          href={pathname === "/help" ? "/help" : helpHref(pathname)}
          aria-current={pathname === "/help" ? "page" : undefined}
          className={clsx(
            "tap group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
            pathname === "/help" ? "bg-brand-50 font-semibold text-brand-700" : "font-medium text-slate-600 hover:translate-x-0.5 hover:bg-slate-50 hover:text-slate-900",
          )}
        >
          <HelpCircle className={clsx("h-[18px] w-[18px] shrink-0", pathname === "/help" ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600")} />
          Help
        </Link>
      </div>
      <div className="m-3 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 p-4 text-white">
        <p className="font-display text-sm font-semibold">Indus Hospital &amp; Health Network</p>
        <p className="mt-0.5 text-xs text-brand-100/80">International affiliations</p>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:pl-[260px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw]">
            {sidebar}
            <button type="button" onClick={() => setMobileOpen(false)} className="tap absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur-xl sm:px-8">
        <button type="button" onClick={() => setMobileOpen(true)} className="tap rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <GlobalSearch />
        <div className="ml-auto flex items-center gap-1">
          <Link
            href={helpHref(pathname)}
            className="tap rounded-xl p-2.5 text-slate-500 hover:-translate-y-px hover:bg-slate-100 hover:text-slate-800"
            aria-label="Help for this page"
            title="Help for this page"
          >
            <HelpCircle className="h-5 w-5" />
          </Link>
          <Notifications />
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="tap flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2 hover:bg-slate-100"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <Avatar name={user.name} size="sm" />
              <span className="hidden text-left sm:block">
                <span className="block text-sm font-semibold leading-tight text-slate-800">{user.name}</span>
                <span className="block text-xs leading-tight text-slate-500">{user.roleLabel}</span>
              </span>
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xl shadow-slate-900/10"
                onMouseLeave={() => setMenuOpen(false)}
              >
                <p className="mb-1 truncate border-b border-slate-100 px-3 py-2.5 text-xs text-slate-500">{user.email}</p>
                <Link role="menuitem" href="/settings" onClick={() => setMenuOpen(false)} className="tap flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  <Settings className="h-4 w-4" /> Profile &amp; password
                </Link>
                <button role="menuitem" type="button" onClick={logout} className="tap flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
