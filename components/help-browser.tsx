"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Crown,
  FileSpreadsheet,
  HelpCircle,
  LifeBuoy,
  Mail,
  Phone,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { HelpFaq, HelpGuide, Permission } from "@/lib/help";
import type { Role } from "@/lib/permissions";

const ICONS: Record<HelpGuide["icon"], LucideIcon> = {
  rocket: Rocket,
  landmark: Building2,
  users: Users,
  calendar: CalendarDays,
  sparkles: Sparkles,
  clipboard: ClipboardList,
  crown: Crown,
  chart: BarChart3,
  sheet: FileSpreadsheet,
  shield: ShieldCheck,
  settings: Settings,
};

const PERMISSION_STYLE: Record<Permission, string> = {
  yes: "bg-green-50 text-green-800 ring-green-200",
  own: "bg-brand-50 text-brand-800 ring-brand-200",
  view: "bg-slate-100 text-slate-700 ring-slate-200",
  no: "bg-white text-slate-400 ring-slate-200",
};

/** All words of the query must appear somewhere in the text (any order, any case). */
function matches(text: string, words: string[]): boolean {
  const t = text.toLowerCase();
  return words.every((w) => t.includes(w));
}

const guideText = (g: HelpGuide) =>
  [g.title, g.summary, ...g.sections.flatMap((s) => [s.heading, s.intro ?? "", ...(s.steps ?? []), ...(s.tips ?? [])])].join(" ");

/**
 * The Help page body: a search box, the guides for the user's role (collapsible; the guide for the page the user
 * came from is opened and scrolled to), "Who can do what", FAQs and the Contact support box.
 */
export function HelpBrowser({
  guides,
  faqs,
  matrix,
  roles,
  permissionLabels,
  myRole,
  initialTopic,
  contact,
  contactIsPlaceholder,
  canEditContact,
}: {
  guides: HelpGuide[];
  faqs: HelpFaq[];
  matrix: { task: string; can: Record<Role, Permission> }[];
  roles: { key: Role; label: string }[];
  permissionLabels: Record<Permission, string>;
  myRole: Role;
  initialTopic: string | null;
  contact: { name: string; email: string | null; phone: string | null; hours: string | null; note: string | null };
  contactIsPlaceholder: boolean;
  canEditContact: boolean;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set(initialTopic ? [initialTopic] : guides.length ? [guides[0].id] : []));
  const scrolled = useRef(false);

  // context help: scroll to the guide for the page the user came from
  useEffect(() => {
    if (!initialTopic || scrolled.current) return;
    scrolled.current = true;
    document.getElementById(initialTopic)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [initialTopic]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const shownGuides = searching ? guides.filter((g) => matches(guideText(g), words)) : guides;
  const shownFaqs = searching ? faqs.filter((f) => matches(`${f.q} ${f.a}`, words)) : faqs;
  const showMatrix = !searching || matches(`who can do what roles permissions ${matrix.map((m) => m.task).join(" ")}`, words);

  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
      {/* ---- contents ---- */}
      <nav aria-label="Help topics" className="lg:sticky lg:top-20 lg:self-start">
        <p className="mb-2 px-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">Topics</p>
        <ul className="space-y-0.5">
          {guides.map((g) => {
            const Icon = ICONS[g.icon];
            const dim = searching && !shownGuides.includes(g);
            return (
              <li key={g.id}>
                <a
                  href={`#${g.id}`}
                  onClick={() => setOpen((cur) => new Set(cur).add(g.id))}
                  className={clsx(
                    "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-100",
                    g.id === initialTopic ? "font-semibold text-brand-700" : "text-slate-700",
                    dim && "opacity-40",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                  {g.title}
                </a>
              </li>
            );
          })}
          <li><a href="#who-can-do-what" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100"><ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden />Who can do what</a></li>
          <li><a href="#faqs" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100"><HelpCircle className="h-4 w-4 text-slate-400" aria-hidden />FAQs</a></li>
          <li><a href="#contact-support" className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100"><LifeBuoy className="h-4 w-4 text-slate-400" aria-hidden />Contact support</a></li>
        </ul>
      </nav>

      <div className="min-w-0 space-y-6">
        {/* ---- search ---- */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search help, e.g. “import”, “rating”, “password”…"
            aria-label="Search help topics"
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-10 text-sm shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <p aria-live="polite" className="sr-only">
          {searching ? `${shownGuides.length} guides and ${shownFaqs.length} questions match` : ""}
        </p>
        {searching && shownGuides.length === 0 && shownFaqs.length === 0 && !showMatrix && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
            Nothing matches “{q.trim()}”. Try another word, or use Contact support below.
          </p>
        )}

        {/* ---- guides ---- */}
        {shownGuides.map((g) => {
          const Icon = ICONS[g.icon];
          const isOpen = searching || open.has(g.id);
          return (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className={clsx("scroll-mt-24 overflow-hidden rounded-2xl border bg-white shadow-card", g.id === initialTopic ? "border-brand-300 ring-2 ring-brand-500/20" : "border-slate-200/80")}>
              <h2 id={`${g.id}-title`} className="m-0">
                <button
                  type="button"
                  onClick={() => toggle(g.id)}
                  aria-expanded={isOpen}
                  aria-controls={`${g.id}-body`}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[16px] font-semibold text-slate-900">{g.title}</span>
                    <span className="block text-sm text-slate-500">{g.summary}</span>
                  </span>
                  <ChevronDown className={clsx("h-5 w-5 shrink-0 text-slate-400 transition", isOpen && "rotate-180")} aria-hidden />
                </button>
              </h2>
              {isOpen && (
                <div id={`${g.id}-body`} className="space-y-5 border-t border-slate-100 px-5 py-5">
                  {g.sections.map((s) => (
                    <div key={s.heading}>
                      <h3 className="font-display text-[15px] font-semibold text-slate-900">{s.heading}</h3>
                      {s.intro && <p className="mt-1 text-sm leading-relaxed text-slate-700">{s.intro}</p>}
                      {s.steps && (
                        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700 marker:font-semibold marker:text-brand-700">
                          {s.steps.map((step) => <li key={step}>{step}</li>)}
                        </ol>
                      )}
                      {s.tips && (
                        <ul className="mt-2 space-y-1 rounded-xl bg-amber-50/70 px-4 py-2.5 text-[13px] leading-relaxed text-amber-900">
                          {s.tips.map((t) => <li key={t}><span className="font-semibold">Tip: </span>{t}</li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                  {g.href && (
                    <Link href={g.href} className="inline-flex text-sm font-medium text-brand-700 hover:underline">
                      Open {g.title} →
                    </Link>
                  )}
                </div>
              )}
            </section>
          );
        })}

        {/* ---- who can do what ---- */}
        {showMatrix && (
          <section id="who-can-do-what" aria-labelledby="who-can-do-what-title" className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <h2 id="who-can-do-what-title" className="font-display text-[16px] font-semibold text-slate-900">Who can do what</h2>
            <p className="mt-1 text-sm text-slate-600">
              “In own scope” means only within the affiliation or chapter the user is assigned to. Your role is highlighted.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="border-b border-slate-200 py-2 pr-3 text-left font-semibold text-slate-700">Task</th>
                    {roles.map((r) => (
                      <th key={r.key} scope="col" className={clsx("border-b border-slate-200 px-2 py-2 text-center text-xs font-semibold", r.key === myRole ? "bg-brand-50 text-brand-800" : "text-slate-600")}>
                        {r.label}
                        {r.key === myRole && <span className="block text-[10px] font-normal">(you)</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.map((row) => (
                    <tr key={row.task}>
                      <th scope="row" className="border-b border-slate-100 py-2 pr-3 text-left font-normal text-slate-800">{row.task}</th>
                      {roles.map((r) => {
                        const p = row.can[r.key];
                        return (
                          <td key={r.key} className={clsx("border-b border-slate-100 px-2 py-2 text-center", r.key === myRole && "bg-brand-50/50")}>
                            <span className={clsx("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1", PERMISSION_STYLE[p])}>{permissionLabels[p]}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ---- FAQs ---- */}
        {shownFaqs.length > 0 && (
          <section id="faqs" aria-labelledby="faqs-title" className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
            <h2 id="faqs-title" className="font-display text-[16px] font-semibold text-slate-900">Frequently asked questions</h2>
            <div className="mt-3 divide-y divide-slate-100">
              {shownFaqs.map((f) => (
                <details key={f.q} className="group py-3" open={searching}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded text-sm font-medium text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                    {f.q}
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* ---- contact support (always shown) ---- */}
        <section id="contact-support" aria-labelledby="contact-support-title" className="scroll-mt-24 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 p-5 text-white shadow-card">
          <div className="flex items-start gap-3">
            <LifeBuoy className="mt-0.5 h-6 w-6 shrink-0 text-white/90" aria-hidden />
            <div className="min-w-0">
              <h2 id="contact-support-title" className="font-display text-[16px] font-semibold">Contact support</h2>
              <p className="mt-0.5 text-sm text-brand-100/90">Can't find what you need? Get in touch:</p>
              <p className="mt-3 font-semibold">{contact.name}</p>
              <ul className="mt-1 space-y-1 text-sm">
                {contact.email && (
                  <li className="flex items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0" aria-hidden />
                    {contactIsPlaceholder ? <span>{contact.email}</span> : <a href={`mailto:${contact.email}`} className="underline underline-offset-2 hover:text-brand-100">{contact.email}</a>}
                  </li>
                )}
                {contact.phone && (
                  <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" aria-hidden />{contact.phone}</li>
                )}
                {contact.hours && <li className="text-brand-100/90">{contact.hours}</li>}
              </ul>
              {contact.note && <p className="mt-2 text-sm text-brand-100/90">{contact.note}</p>}
              {canEditContact && (
                <Link href="/settings?tab=help" className="mt-3 inline-flex text-sm font-medium underline underline-offset-2 hover:text-brand-100">
                  Change these details in Settings
                </Link>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
