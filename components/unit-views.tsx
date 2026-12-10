// Grid and list views (with permission-aware actions) for affiliations (table chapters) and chapters (table sub_chapters).
import Link from "next/link";
import { Eye, MapPin, MessageCircle, UserRound, UsersRound } from "lucide-react";
import type { ChapterRow, SubChapterRow } from "@/lib/data/units";
import { canManageChapter, canManageReference, canManageSubChapter, type SessionUser } from "@/lib/permissions";
import { ActiveBadge, CardGrid, EmptyState, LinkButton, RecordCard, Table, Td, Th } from "./ui";
import { RowLink } from "./client/row-link";
import { ActionButton, DeleteButton } from "./client/action-button";
import { EditLink } from "./client/edit-link";

function ViewButton({ href }: { href: string }) {
  return (
    <LinkButton href={href} variant="ghost" size="sm">
      <Eye className="h-4 w-4" /> View
    </LinkButton>
  );
}

/** One calm line: the first lead, plus how many more. */
function LeadLine({ leads, none }: { leads: string | null; none: string }) {
  if (!leads) return <p className="flex items-center gap-2 text-slate-400"><UserRound className="h-4 w-4 shrink-0" />{none}</p>;
  // "Name (Role), Name (Role)" – split on the commas that start a new "Name (Role)".
  const all = leads.split(/,\s(?=[^,]*\()/);
  return (
    <p className="flex items-center gap-2" title={leads}>
      <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="truncate">{all[0]}</span>
      {all.length > 1 && <span className="shrink-0 text-xs text-slate-400">+{all.length - 1} more</span>}
    </p>
  );
}

const leadsOrNone = (leads: string | null, none = "No lead assigned") => leads ?? <span className="text-slate-400">{none}</span>;

/** "Open WhatsApp group" (new tab). Only rendered on pages / cards of chapters the signed-in user can see. */
export function WhatsAppButton({ link, compact }: { link: string | null; compact?: boolean }) {
  if (!link || !/^https:\/\//i.test(link)) return null;
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={
        compact
          ? "relative z-10 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
          : "btn rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
      }
    >
      <MessageCircle className="h-4 w-4" aria-hidden /> Open WhatsApp group
    </a>
  );
}

/** "City, Region, Country" */
export function placeLine(s: { city: string | null; region: string | null; country: string | null }): string {
  return [s.city, s.region, s.country].filter(Boolean).join(", ");
}

// ---------------- Affiliations ----------------
export function ChapterActions({ user, c, view = true, compact, redirectTo }: { user: SessionUser; c: ChapterRow; view?: boolean; compact?: boolean; redirectTo?: string }) {
  const admin = canManageReference(user);
  return (
    <>
      {view && <ViewButton href={`/chapters/${c.id}`} />}
      {canManageChapter(user, c.id) && <EditLink href={`/chapters/${c.id}/edit`} iconOnly={compact} />}
      {admin && !c.is_active && <ActionButton url={`/api/chapters/${c.id}`} body={{ is_active: true }} label="Reactivate" size="sm" success="Affiliation reactivated" />}
      {admin && (
        <DeleteButton
          url={`/api/chapters/${c.id}`}
          what="affiliation"
          name={c.name}
          iconOnly={compact}
          redirectTo={redirectTo}
          deactivate={c.is_active ? { url: `/api/chapters/${c.id}`, body: { is_active: false }, success: "Affiliation deactivated" } : undefined}
        />
      )}
    </>
  );
}

export function ChapterGrid({ user, rows }: { user: SessionUser; rows: ChapterRow[] }) {
  if (!rows.length) return <EmptyState title="No affiliations found" />;
  return (
    <CardGrid>
      {rows.map((c) => (
        <RecordCard
          key={c.id}
          href={`/chapters/${c.id}`}
          title={c.name}
          subtitle={c.established_year ? `Since ${c.established_year}` : undefined}
          badge={!c.is_active && <ActiveBadge active={false} />}
          muted={!c.is_active}
          meta={
            <div className="space-y-2">
              <LeadLine leads={c.leads} none="No affiliation lead yet" />
              <p className="flex items-center gap-2 text-xs" title="Active affiliation-level Board / Executive / Non-Executive members">
                <UsersRound className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <Link href={`/chapters/${c.id}?tab=members`} className="relative z-10 truncate hover:text-brand-700 hover:underline">
                  Board {c.board_members} · Executive {c.executive_members} · Non-Executive {c.non_executive_members}
                </Link>
              </p>
            </div>
          }
          stats={[
            { label: "chapters", value: c.sub_chapters },
            { label: "volunteers", value: c.volunteers },
            { label: "events", value: c.events },
          ]}
          actions={<ChapterActions user={user} c={c} view={false} compact />}
        />
      ))}
    </CardGrid>
  );
}

export function ChapterList({ user, rows }: { user: SessionUser; rows: ChapterRow[] }) {
  if (!rows.length) return <EmptyState title="No affiliations found" />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Affiliation</Th>
          <Th>Management</Th>
          <Th className="text-right">Chapters</Th>
          <Th>Members</Th>
          <Th className="text-right">Active volunteers</Th>
          <Th className="text-right">Events</Th>
          <Th className="text-right">Open tasks</Th>
          <Th>Status</Th>
          <Th className="text-right">Actions</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((c) => (
          <RowLink key={c.id} href={`/chapters/${c.id}`}>
            <Td><Link href={`/chapters/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.name}</Link></Td>
            <Td className="max-w-xs text-xs">{leadsOrNone(c.leads, "Not assigned")}</Td>
            <Td className="text-right tabular-nums">{c.sub_chapters}</Td>
            <Td className="whitespace-nowrap text-xs">
              <Link href={`/chapters/${c.id}?tab=members`} className="hover:text-brand-700 hover:underline" title="Board · Executive · Non-Executive (active)">
                {c.board_members} · {c.executive_members} · {c.non_executive_members}
              </Link>
            </Td>
            <Td className="text-right tabular-nums">{c.volunteers}</Td>
            <Td className="text-right tabular-nums">{c.events}</Td>
            <Td className="text-right tabular-nums">{c.open_tasks}</Td>
            <Td><ActiveBadge active={c.is_active} /></Td>
            <Td className="text-right"><div className="flex justify-end gap-1"><ChapterActions user={user} c={c} view={false} /></div></Td>
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}

// ---------------- Chapters (table sub_chapters) ----------------
export function SubChapterActions({ user, s, view = true, compact, redirectTo }: { user: SessionUser; s: SubChapterRow; view?: boolean; compact?: boolean; redirectTo?: string }) {
  const manageParent = canManageChapter(user, s.chapter_id);
  return (
    <>
      {view && <ViewButton href={`/sub-chapters/${s.id}`} />}
      {canManageSubChapter(user, s.chapter_id, s.id) && <EditLink href={`/sub-chapters/${s.id}/edit`} iconOnly={compact} />}
      {manageParent && !s.is_active && <ActionButton url={`/api/sub-chapters/${s.id}`} body={{ is_active: true }} label="Reactivate" size="sm" success="Chapter reactivated" />}
      {manageParent && (
        <DeleteButton
          url={`/api/sub-chapters/${s.id}`}
          what="chapter"
          name={s.name}
          iconOnly={compact}
          redirectTo={redirectTo}
          deactivate={s.is_active ? { url: `/api/sub-chapters/${s.id}`, body: { is_active: false }, success: "Chapter deactivated" } : undefined}
        />
      )}
    </>
  );
}

export function SubChapterGrid({ user, rows, showParent = true }: { user: SessionUser; rows: SubChapterRow[]; showParent?: boolean }) {
  if (!rows.length) return <EmptyState title="No chapters yet" />;
  return (
    <CardGrid>
      {rows.map((s) => (
        <RecordCard
          key={s.id}
          href={`/sub-chapters/${s.id}`}
          title={s.name}
          subtitle={showParent ? s.chapter_name : undefined}
          badge={!s.is_active && <ActiveBadge active={false} />}
          muted={!s.is_active}
          meta={
            <div className="space-y-2">
              <p className="flex items-center gap-2" title="City, Region, Country">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <span className="truncate">{placeLine(s) || <span className="text-slate-400">Location not set</span>}</span>
              </p>
              <LeadLine leads={s.leads} none="No lead yet" />
              <p className="flex items-center gap-2 text-xs" title="Active Board / Executive / Non-Executive members">
                <UsersRound className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                <Link href={`/sub-chapters/${s.id}?tab=members`} className="relative z-10 truncate hover:text-brand-700 hover:underline">
                  Board {s.board_members} · Executive {s.executive_members} · Non-Executive {s.non_executive_members}
                </Link>
              </p>
              {s.whatsapp_group_link && <div className="pt-1"><WhatsAppButton link={s.whatsapp_group_link} compact /></div>}
            </div>
          }
          stats={[
            { label: "team", value: <Link href={`/sub-chapters/${s.id}?tab=team`} className="relative z-10 hover:text-brand-700 hover:underline">{s.volunteers}</Link> },
            { label: "events", value: <Link href={`/sub-chapters/${s.id}?tab=events`} className="relative z-10 hover:text-brand-700 hover:underline">{s.events}</Link> },
            { label: "open tasks", value: s.open_tasks },
          ]}
          actions={<SubChapterActions user={user} s={s} view={false} compact />}
        />
      ))}
    </CardGrid>
  );
}

export function SubChapterList({ user, rows, showParent = true }: { user: SessionUser; rows: SubChapterRow[]; showParent?: boolean }) {
  if (!rows.length) return <EmptyState title="No chapters yet" />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Chapter</Th>
          {showParent && <Th>Affiliation</Th>}
          <Th>Country</Th>
          <Th>City</Th>
          <Th>Region</Th>
          <Th>Management</Th>
          <Th className="text-right">Team</Th>
          <Th>Members</Th>
          <Th className="text-right">Events</Th>
          <Th className="text-right">Open tasks</Th>
          <Th>Status</Th>
          <Th className="text-right">Actions</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((s) => (
          <RowLink key={s.id} href={`/sub-chapters/${s.id}`}>
            <Td><Link href={`/sub-chapters/${s.id}`} className="font-medium text-brand-700 hover:underline">{s.name}</Link></Td>
            {showParent && <Td>{s.chapter_name}</Td>}
            <Td>{s.country ?? "—"}</Td>
            <Td>{s.city ?? "—"}</Td>
            <Td>{s.region ?? "—"}</Td>
            <Td className="max-w-xs text-xs">{leadsOrNone(s.leads, "Not assigned")}</Td>
            <Td className="text-right tabular-nums"><Link href={`/sub-chapters/${s.id}?tab=team`} className="hover:text-brand-700 hover:underline">{s.volunteers}</Link></Td>
            <Td className="whitespace-nowrap text-xs">
              <Link href={`/sub-chapters/${s.id}?tab=members`} className="hover:text-brand-700 hover:underline" title="Board · Executive · Non-Executive (active)">
                {s.board_members} · {s.executive_members} · {s.non_executive_members}
              </Link>
            </Td>
            <Td className="text-right tabular-nums"><Link href={`/sub-chapters/${s.id}?tab=events`} className="hover:text-brand-700 hover:underline">{s.events}</Link></Td>
            <Td className="text-right tabular-nums">{s.open_tasks}</Td>
            <Td><ActiveBadge active={s.is_active} /></Td>
            <Td className="text-right"><div className="flex justify-end gap-1"><WhatsAppButton link={s.whatsapp_group_link} compact /><SubChapterActions user={user} s={s} view={false} /></div></Td>
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}
