// Program "Team" tab: one card per work area with its area lead and volunteers. Server component.
import Link from "next/link";
import { Crown } from "lucide-react";
import type { ProgramTeam } from "@/lib/data/program-assignments";
import { phoneDisplay } from "@/lib/format";
import { Badge, cn } from "./ui";

export function ProgramTeamCards({ team, showContacts }: { team: ProgramTeam; showContacts: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {team.areas.map((a) => {
        const count = a.people.length + a.hidden;
        const lead = a.people.find((p) => p.is_area_lead);
        return (
          <section
            key={a.id}
            id={`area-${a.id}`}
            className={cn("flex flex-col rounded-2xl border p-4 shadow-card", count === 0 ? "border-amber-200 bg-amber-50/50" : "border-slate-200/80 bg-white")}
          >
            <header className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-display text-[15px] font-semibold text-slate-900">
                  {a.name}
                  {!a.is_active && <span className="ml-1 text-xs font-normal text-slate-400">(deactivated)</span>}
                </h3>
                {lead && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-800">
                    <Crown className="h-3.5 w-3.5" aria-hidden /> Lead: {lead.name}
                  </p>
                )}
              </div>
              {count === 0 ? <Badge tone="orange">Unassigned</Badge> : <Badge tone="blue">{count} volunteer{count === 1 ? "" : "s"}</Badge>}
            </header>
            {count === 0 ? (
              <p className="text-sm text-amber-800">Nobody is assigned to this work area yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {a.people.map((p) => (
                  <li key={p.id} className="py-2 text-sm">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/volunteers/${p.volunteer_id}`} className="font-medium text-brand-700 hover:underline">{p.name}</Link>
                      {p.is_area_lead && <Badge tone="orange">Area lead</Badge>}
                      {!p.active && <span className="text-xs text-slate-400">(inactive)</span>}
                    </div>
                    <p className="text-xs text-slate-500">
                      <Link href={`/chapters/${p.chapter_id}`} className="hover:underline">{p.chapter_name}</Link>
                      {p.sub_chapter_id && (
                        <>
                          {" / "}
                          <Link href={`/sub-chapters/${p.sub_chapter_id}`} className="hover:underline">{p.sub_chapter_name}</Link>
                        </>
                      )}
                    </p>
                    {showContacts && (p.email || p.phone) && (
                      <p className="text-xs text-slate-500">
                        {p.email && <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a>}
                        {p.email && p.phone && " · "}
                        {p.phone && phoneDisplay(p.phone_code, p.phone)}
                      </p>
                    )}
                    {p.notes && <p className="mt-0.5 text-xs italic text-slate-500">{p.notes}</p>}
                  </li>
                ))}
                {a.hidden > 0 && (
                  <li className="py-2 text-xs text-slate-500">
                    {a.hidden} more volunteer{a.hidden === 1 ? "" : "s"} outside your affiliation or chapter.
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Compact list for the Overview tab: each work area with its lead and number of volunteers. */
export function ProgramTeamSummary({ team, href }: { team: ProgramTeam; href: string }) {
  return (
    <ul className="divide-y divide-slate-100">
      {team.areas.map((a) => {
        const count = a.people.length + a.hidden;
        const lead = a.people.find((p) => p.is_area_lead);
        return (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <Link href={`${href}#area-${a.id}`} className="min-w-0 font-medium text-slate-800 hover:text-brand-700 hover:underline">{a.name}</Link>
            <span className="shrink-0 text-xs text-slate-500">
              {count === 0 ? <Badge tone="orange">Unassigned</Badge> : `${count} volunteer${count === 1 ? "" : "s"}${lead ? ` · lead ${lead.name}` : ""}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
