// Board / Executive / Non-Executive members of an affiliation or a chapter (table unit_members): the shared Members
// tab used on both detail pages, and the "Memberships" list on a volunteer profile. Server components.
import Link from "next/link";
import { Briefcase, Crown, UsersRound } from "lucide-react";
import type { UnitMemberRow } from "@/lib/data/unit-members";
import { MEMBER_LEVEL_LABELS, MEMBER_TYPES, MEMBER_TYPE_LABELS, MEMBER_TYPE_TITLES, unitPath, type MemberLevel, type MemberType } from "@/lib/constants";
import { formatDate, phoneDisplay } from "@/lib/format";
import { Badge, EmptyState, Table, Td, Th } from "./ui";
import { ActionButton, DeleteButton } from "./client/action-button";
import { EditLink } from "./client/edit-link";

const TYPE_ICONS: Record<MemberType, typeof Crown> = { board: Crown, executive: Briefcase, non_executive: UsersRound };

/** The unit whose Members tab is shown. */
export interface MembersUnit {
  level: MemberLevel;
  id: string;
  name: string;
}

function MemberActions({ m }: { m: UnitMemberRow }) {
  return (
    <div className="flex justify-end gap-1">
      <EditLink href={`${unitPath(m.level, m.unit_id)}/members/${m.id}/edit`} />
      {m.status === "active" && (
        <ActionButton
          url={`/api/chapter-members/${m.id}`}
          body={{ end: true }}
          variant="ghost"
          size="sm"
          label="End"
          success="Membership ended"
          confirm={{
            title: `End ${m.full_name}'s ${MEMBER_TYPE_LABELS[m.member_type]} membership?`,
            message: "The membership is kept as history with status Former and today's date as its end date. The volunteer record is not changed.",
            confirmLabel: "End membership",
            danger: true,
          }}
        />
      )}
      <DeleteButton
        url={`/api/chapter-members/${m.id}`}
        what="membership"
        name={`${m.full_name} (${MEMBER_TYPE_LABELS[m.member_type]})`}
        iconOnly
        note="Use End instead to keep it as history. The volunteer record is kept."
      />
    </div>
  );
}

function MemberTable({ rows, manage, contacts }: { rows: UnitMemberRow[]; manage: boolean; contacts: boolean }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Name</Th>
          <Th>Position</Th>
          {contacts && <Th>Phone</Th>}
          {contacts && <Th>Email</Th>}
          <Th>Since</Th>
          <Th>Status</Th>
          {manage && <Th className="text-right">Actions</Th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((m) => (
          <tr key={m.id} className={m.status === "former" ? "bg-slate-50/60 text-slate-500" : "hover:bg-slate-50/70"}>
            <Td>
              <Link href={`/volunteers/${m.volunteer_id}`} className="font-medium text-brand-700 hover:underline">{m.full_name}</Link>
              <div className="text-xs text-slate-400">{m.volunteer_code}</div>
              {m.notes && <div className="mt-0.5 max-w-xs truncate text-xs text-slate-500" title={m.notes}>{m.notes}</div>}
            </Td>
            <Td>{m.position ?? <span className="text-slate-400">—</span>}</Td>
            {contacts && <Td className="whitespace-nowrap text-xs">{phoneDisplay(m.phone_code, m.phone)}</Td>}
            {contacts && <Td className="text-xs">{m.email ? <a href={`mailto:${m.email}`} className="hover:text-brand-700 hover:underline">{m.email}</a> : "—"}</Td>}
            <Td className="whitespace-nowrap text-xs">
              {m.start_date ? formatDate(m.start_date) : "—"}
              {m.end_date && <div className="text-slate-400">until {formatDate(m.end_date)}</div>}
            </Td>
            <Td>{m.status === "active" ? <Badge tone="green">Active</Badge> : <Badge>Former</Badge>}</Td>
            {manage && <Td className="text-right"><MemberActions m={m} /></Td>}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** One section (e.g. Board Members): active members, with former ones folded away. */
function MemberSection({ unit, type, rows, manage, contacts }: { unit: MembersUnit; type: MemberType; rows: UnitMemberRow[]; manage: boolean; contacts: boolean }) {
  const Icon = TYPE_ICONS[type];
  const active = rows.filter((r) => r.status === "active");
  const former = rows.filter((r) => r.status === "former");
  const headingId = `members-${type}`;
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-900 px-5 py-3 text-white">
        <h2 id={headingId} className="flex items-center gap-2.5 font-display text-[15px] font-semibold">
          <Icon className="h-5 w-5 text-white/90" aria-hidden />
          {MEMBER_TYPE_TITLES[type]}
          <span className="rounded-full bg-white/15 px-2 text-xs font-medium tabular-nums">{active.length}</span>
        </h2>
        {manage && (
          <Link href={`${unitPath(unit.level, unit.id)}/members/new?type=${type}`} className="btn rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-brand-900 hover:bg-brand-50">
            + Add <span className="sr-only">{MEMBER_TYPE_TITLES[type]}</span>
          </Link>
        )}
      </div>
      <div className="p-5">
        {active.length === 0 ? (
          <p className="text-sm text-slate-500">No active {MEMBER_TYPE_TITLES[type].toLowerCase()} yet.{manage ? " Use Add to add one." : ""}</p>
        ) : (
          <MemberTable rows={active} manage={manage} contacts={contacts} />
        )}
        {former.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-slate-600 hover:text-brand-700">Former {MEMBER_TYPE_TITLES[type].toLowerCase()} ({former.length})</summary>
            <div className="mt-3">
              <MemberTable rows={former} manage={manage} contacts={contacts} />
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

/** The Members tab of an affiliation or a chapter: Board, Executive and Non-Executive sections. */
export function MembersTab({ unit, rows, manage, contacts, note }: { unit: MembersUnit; rows: UnitMemberRow[]; manage: boolean; contacts: boolean; note?: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Board, Executive and Non-Executive members of {unit.name}. Each member is a volunteer record; ending a membership keeps it as history.
        {note && <> {note}</>}
      </p>
      {MEMBER_TYPES.map((t) => (
        <MemberSection key={t} unit={unit} type={t} rows={rows.filter((m) => m.member_type === t)} manage={manage} contacts={contacts} />
      ))}
    </div>
  );
}

/** "Memberships" on a volunteer profile: affiliation and chapter memberships. */
export function MembershipsList({ rows }: { rows: UnitMemberRow[] }) {
  if (!rows.length) return <EmptyState title="Not a Board, Executive or Non-Executive member of any affiliation or chapter." />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Level</Th>
          <Th>Name</Th>
          <Th>Type</Th>
          <Th>Position</Th>
          <Th>Dates</Th>
          <Th>Status</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((m) => (
          <tr key={m.id} className={m.status === "former" ? "text-slate-500" : undefined}>
            <Td>{MEMBER_LEVEL_LABELS[m.level]}</Td>
            <Td>
              <Link href={`${unitPath(m.level, m.unit_id)}?tab=members`} className="font-medium text-brand-700 hover:underline">{m.unit_name}</Link>
              {m.level === "chapter" && <div className="text-xs text-slate-400">{m.chapter_name}</div>}
            </Td>
            <Td>{MEMBER_TYPE_LABELS[m.member_type]}</Td>
            <Td>{m.position ?? "—"}</Td>
            <Td className="whitespace-nowrap text-xs">
              {m.start_date ? formatDate(m.start_date) : "—"} – {m.end_date ? formatDate(m.end_date) : m.status === "active" ? "present" : "—"}
            </Td>
            <Td>{m.status === "active" ? <Badge tone="green">Active</Badge> : <Badge>Former</Badge>}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
