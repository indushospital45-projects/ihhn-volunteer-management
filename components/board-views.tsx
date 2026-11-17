import Link from "next/link";
import { Briefcase, Mail, MapPin, Phone } from "lucide-react";
import type { BoardMemberRow } from "@/lib/data/board";
import { formatDate, phoneDisplay } from "@/lib/format";
import { Avatar, Badge, CardGrid, EmptyState, cn } from "./ui";
import { DeleteButton } from "./client/action-button";
import { EditLink } from "./client/edit-link";

export function termLabel(m: Pick<BoardMemberRow, "term_start" | "term_end">): string | null {
  if (!m.term_start && !m.term_end) return null;
  return `${m.term_start ? formatDate(m.term_start) : "—"} – ${m.term_end ? formatDate(m.term_end) : "present"}`;
}

export function BoardMemberActions({ m, canManage, redirectTo, compact = true }: { m: BoardMemberRow; canManage: boolean; redirectTo?: string; compact?: boolean }) {
  if (!canManage) return null;
  return (
    <>
      <EditLink href={`/board-members/${m.id}/edit`} iconOnly={compact} label={compact ? "Edit" : "Edit profile"} size={compact ? "sm" : "md"} />
      <DeleteButton
        url={`/api/board-members/${m.id}`}
        what="board member"
        name={`${m.full_name} (${m.position})`}
        iconOnly={compact}
        size={compact ? "sm" : "md"}
        redirectTo={redirectTo}
        note="To keep them in the board history instead, edit the profile and set the status to “Former board member”."
      />
    </>
  );
}

function MemberCard({ m, canManage }: { m: BoardMemberRow; canManage: boolean }) {
  const term = termLabel(m);
  const work = [m.profession, m.organization].filter(Boolean).join(" · ");
  return (
    <article className={cn("card-link relative flex flex-col rounded-2xl border border-slate-200/70 bg-white", m.status === "former" && "opacity-75")}>
      <div className="flex-1 px-6 pb-5 pt-6">
        <div className="flex items-start gap-4">
          <Avatar name={m.full_name} />
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base font-semibold leading-snug text-slate-900">
              <Link href={`/board-members/${m.id}`} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
                {m.full_name}
              </Link>
            </h3>
            <p className="mt-0.5 text-sm font-medium text-brand-700">{m.position}</p>
            {term && <p className="mt-0.5 text-xs text-slate-400">{term}</p>}
          </div>
          {m.status === "former" && <Badge>Former</Badge>}
        </div>
        <ul className="mt-5 space-y-2 text-sm text-slate-600">
          {work && <li className="flex items-center gap-2"><Briefcase className="h-4 w-4 shrink-0 text-slate-400" /><span className="truncate">{work}</span></li>}
          {m.city && <li className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-slate-400" /><span className="truncate">{m.city}</span></li>}
          {m.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-slate-400" /><span className="truncate">{m.email}</span></li>}
          {m.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-slate-400" /><span className="truncate">{phoneDisplay(m.phone_code, m.phone)}</span></li>}
        </ul>
        {m.bio && <p className="mt-4 line-clamp-2 text-sm text-slate-500">{m.bio}</p>}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-3.5">
        <span className="text-[13px] font-medium text-brand-700">View full profile →</span>
        <div className="relative z-10 flex items-center gap-0.5">
          <BoardMemberActions m={m} canManage={canManage} />
        </div>
      </div>
    </article>
  );
}

export function BoardGrid({ rows, canManage }: { rows: BoardMemberRow[]; canManage: boolean }) {
  const current = rows.filter((m) => m.status === "active");
  const former = rows.filter((m) => m.status === "former");
  if (!rows.length) {
    return (
      <EmptyState
        title="No board members yet"
        description={canManage ? "Add the chapter's chair, treasurer, secretary and other board members with their full profiles." : "This chapter has not listed its board yet."}
      />
    );
  }
  return (
    <div className="space-y-10">
      <section>
        <h3 className="mb-4 font-display text-base font-semibold text-slate-900">
          Current board <span className="ml-1 text-sm font-medium text-slate-400">{current.length}</span>
        </h3>
        {current.length ? (
          <CardGrid>{current.map((m) => <MemberCard key={m.id} m={m} canManage={canManage} />)}</CardGrid>
        ) : (
          <EmptyState title="No current board members" />
        )}
      </section>
      {former.length > 0 && (
        <section>
          <h3 className="mb-4 font-display text-base font-semibold text-slate-900">
            Former board members <span className="ml-1 text-sm font-medium text-slate-400">{former.length}</span>
          </h3>
          <CardGrid>{former.map((m) => <MemberCard key={m.id} m={m} canManage={canManage} />)}</CardGrid>
        </section>
      )}
    </div>
  );
}
