// Grid and list views (with permission-aware actions) for main chapters and sub-chapters.
import Link from "next/link";
import { Eye, UserRound } from "lucide-react";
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

// ---------------- Main chapters ----------------
export function ChapterActions({ user, c, view = true, compact, redirectTo }: { user: SessionUser; c: ChapterRow; view?: boolean; compact?: boolean; redirectTo?: string }) {
  const admin = canManageReference(user);
  return (
    <>
      {view && <ViewButton href={`/chapters/${c.id}`} />}
      {canManageChapter(user, c.id) && <EditLink href={`/chapters/${c.id}/edit`} iconOnly={compact} />}
      {admin && !c.is_active && <ActionButton url={`/api/chapters/${c.id}`} body={{ is_active: true }} label="Reactivate" size="sm" success="Chapter reactivated" />}
      {admin && (
        <DeleteButton
          url={`/api/chapters/${c.id}`}
          what="main chapter"
          name={c.name}
          iconOnly={compact}
          redirectTo={redirectTo}
          deactivate={c.is_active ? { url: `/api/chapters/${c.id}`, body: { is_active: false }, success: "Chapter deactivated" } : undefined}
        />
      )}
    </>
  );
}

export function ChapterGrid({ user, rows }: { user: SessionUser; rows: ChapterRow[] }) {
  if (!rows.length) return <EmptyState title="No main chapters found" />;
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
          meta={<LeadLine leads={c.leads} none="No chapter lead yet" />}
          stats={[
            { label: "sub-chapters", value: c.sub_chapters },
            { label: "volunteers", value: c.volunteers },
            { label: "open tasks", value: c.open_tasks },
          ]}
          actions={<ChapterActions user={user} c={c} view={false} compact />}
        />
      ))}
    </CardGrid>
  );
}

export function ChapterList({ user, rows }: { user: SessionUser; rows: ChapterRow[] }) {
  if (!rows.length) return <EmptyState title="No main chapters found" />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Main chapter</Th>
          <Th>Leadership</Th>
          <Th className="text-right">Sub-chapters</Th>
          <Th className="text-right">Active volunteers</Th>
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
            <Td className="text-right tabular-nums">{c.volunteers}</Td>
            <Td className="text-right tabular-nums">{c.open_tasks}</Td>
            <Td><ActiveBadge active={c.is_active} /></Td>
            <Td className="text-right"><div className="flex justify-end gap-1"><ChapterActions user={user} c={c} view={false} /></div></Td>
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}

// ---------------- Sub-chapters ----------------
export function SubChapterActions({ user, s, view = true, compact, redirectTo }: { user: SessionUser; s: SubChapterRow; view?: boolean; compact?: boolean; redirectTo?: string }) {
  const manageParent = canManageChapter(user, s.chapter_id);
  return (
    <>
      {view && <ViewButton href={`/sub-chapters/${s.id}`} />}
      {canManageSubChapter(user, s.chapter_id, s.id) && <EditLink href={`/sub-chapters/${s.id}/edit`} iconOnly={compact} />}
      {manageParent && !s.is_active && <ActionButton url={`/api/sub-chapters/${s.id}`} body={{ is_active: true }} label="Reactivate" size="sm" success="Sub-chapter reactivated" />}
      {manageParent && (
        <DeleteButton
          url={`/api/sub-chapters/${s.id}`}
          what="sub-chapter"
          name={s.name}
          iconOnly={compact}
          redirectTo={redirectTo}
          deactivate={s.is_active ? { url: `/api/sub-chapters/${s.id}`, body: { is_active: false }, success: "Sub-chapter deactivated" } : undefined}
        />
      )}
    </>
  );
}

export function SubChapterGrid({ user, rows, showParent = true }: { user: SessionUser; rows: SubChapterRow[]; showParent?: boolean }) {
  if (!rows.length) return <EmptyState title="No sub-chapters yet" />;
  return (
    <CardGrid>
      {rows.map((s) => (
        <RecordCard
          key={s.id}
          href={`/sub-chapters/${s.id}`}
          title={s.name}
          subtitle={showParent ? s.chapter_name : s.city ?? undefined}
          badge={!s.is_active && <ActiveBadge active={false} />}
          muted={!s.is_active}
          meta={<LeadLine leads={s.leads} none="No lead yet" />}
          stats={[
            { label: "volunteers", value: s.volunteers },
            { label: "open tasks", value: s.open_tasks },
          ]}
          actions={<SubChapterActions user={user} s={s} view={false} compact />}
        />
      ))}
    </CardGrid>
  );
}

export function SubChapterList({ user, rows, showParent = true }: { user: SessionUser; rows: SubChapterRow[]; showParent?: boolean }) {
  if (!rows.length) return <EmptyState title="No sub-chapters yet" />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Sub-chapter</Th>
          {showParent && <Th>Main chapter</Th>}
          <Th>City</Th>
          <Th>Leadership</Th>
          <Th className="text-right">Active volunteers</Th>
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
            <Td>{s.city ?? "—"}</Td>
            <Td className="max-w-xs text-xs">{leadsOrNone(s.leads, "Not assigned")}</Td>
            <Td className="text-right tabular-nums">{s.volunteers}</Td>
            <Td className="text-right tabular-nums">{s.open_tasks}</Td>
            <Td><ActiveBadge active={s.is_active} /></Td>
            <Td className="text-right"><div className="flex justify-end gap-1"><SubChapterActions user={user} s={s} view={false} /></div></Td>
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}
