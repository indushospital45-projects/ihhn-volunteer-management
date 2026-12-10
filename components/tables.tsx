import Link from "next/link";
import { Pencil } from "lucide-react";
import type { LeadershipRow } from "@/lib/data/leadership";
import type { VolunteerListRow } from "@/lib/data/volunteers";
import type { TaskRow } from "@/lib/data/tasks";
import type { AssociationRow } from "@/lib/data/programs";
import { formatDate, formatDateTime, phoneDisplay } from "@/lib/format";
import { CardGrid, EmptyState, RecordCard, StatusBadge, Table, Td, Th, Badge, LinkButton } from "./ui";
import { EndLeadershipButton } from "./forms/leadership-forms";
import { EditLink as ReturnEditLink } from "./client/edit-link";
import { EditProgramLinkButton } from "./forms/program-forms";
import { ActionButton, DeleteButton } from "./client/action-button";
import { RowLink } from "./client/row-link";
import { RatingStars } from "./rating";
import { CategoryChips } from "./category-chips";

function EditLink({ href }: { href: string }) {
  return (
    <LinkButton href={href} variant="secondary" size="sm">
      <Pencil className="h-4 w-4" /> Edit
    </LinkButton>
  );
}

export function LeadershipTable({
  rows,
  manageable,
  showUnit = true,
  showRating = false,
  empty = "No management roles assigned yet.",
}: {
  rows: LeadershipRow[];
  manageable: (r: LeadershipRow) => boolean;
  showUnit?: boolean;
  /** the person's star rating (internal: pass canViewRatings(user)) */
  showRating?: boolean;
  empty?: string;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Name</Th>
          <Th>Role</Th>
          {showUnit && <Th>Unit</Th>}
          <Th>Contact</Th>
          <Th>Period</Th>
          {showRating && <Th>Rating</Th>}
          <Th>Status</Th>
          <Th className="text-right">Actions</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <RowLink key={r.id} href={`/volunteers/${r.volunteer_id}`} className={r.status === "ended" ? "bg-slate-50/60 text-slate-500" : undefined}>
            <Td>
              <Link href={`/volunteers/${r.volunteer_id}`} className="font-medium text-brand-700 hover:underline">{r.volunteer_name}</Link>
              <div className="text-xs text-slate-400">{r.volunteer_code}</div>
            </Td>
            <Td>
              {r.role_name}
              {r.notes && <div className="line-clamp-1 max-w-[16rem] text-xs text-slate-400">{r.notes}</div>}
            </Td>
            {showUnit && (
              <Td>
                <Link href={r.sub_chapter_id ? `/sub-chapters/${r.sub_chapter_id}` : `/chapters/${r.chapter_id}`} className="hover:underline">
                  {r.chapter_name}{r.sub_chapter_name ? ` / ${r.sub_chapter_name}` : ""}
                </Link>
              </Td>
            )}
            <Td>
              <div className="text-xs">{r.email ?? "—"}</div>
              <div className="text-xs">{phoneDisplay(r.phone_code, r.phone)}</div>
            </Td>
            <Td className="whitespace-nowrap text-xs">{formatDate(r.start_date)} – {r.end_date ? formatDate(r.end_date) : "present"}</Td>
            {showRating && <Td><RatingStars rating={r.current_rating} size="xs" /></Td>}
            <Td><StatusBadge status={r.status} /></Td>
            <Td className="text-right">
              {manageable(r) && (
                <div className="flex justify-end gap-1">
                  <ReturnEditLink href={`/management/${r.id}/edit`} />
                  {r.status === "active" && <EndLeadershipButton id={r.id} name={r.volunteer_name} role={r.role_name} startDate={r.start_date} />}
                  <DeleteButton
                    url={`/api/leadership/${r.id}`}
                    what="management role"
                    name={`${r.volunteer_name} – ${r.role_name}`}
                    iconOnly
                    note={r.status === "active" ? "Use “End role” instead if the person stepped down; deleting removes the role from the management history." : "Deleting removes this entry from the management history."}
                  />
                </div>
              )}
            </Td>
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}

export function VolunteerTable({
  rows,
  showUnit = true,
  empty = "No volunteers yet.",
  manageable,
  showEvents = false,
  showRating = false,
}: {
  rows: VolunteerListRow[];
  showUnit?: boolean;
  empty?: string;
  /** optional column: number of events each volunteer helped at */
  showEvents?: boolean;
  /** "Rating" column (internal: pass canViewRatings(user)) */
  showRating?: boolean;
  /** When given, rows the user may change get Edit / Delete actions. */
  manageable?: (v: VolunteerListRow) => boolean;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Volunteer</Th>
          {showUnit && <Th>Affiliation / Chapter</Th>}
          <Th>Designation</Th>
          <Th>Contact</Th>
          {showRating && <Th>Rating</Th>}
          <Th>Onboarding</Th>
          <Th>Status</Th>
          {showEvents && <Th className="text-right">Events</Th>}
          {manageable && <Th className="text-right">Actions</Th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((v) => (
          <RowLink key={v.id} href={`/volunteers/${v.id}`}>
            <Td>
              <Link href={`/volunteers/${v.id}`} className="font-medium text-brand-700 hover:underline">{v.full_name}</Link>
              <div className="text-xs text-slate-400">{v.volunteer_code}</div>
              {v.profile_incomplete && <div className="mt-0.5"><Badge tone="orange">Profile incomplete</Badge></div>}
              {v.leadership && <div className="mt-0.5 text-xs text-accent-600">{v.leadership}</div>}
              <CategoryChips categories={v.categories ?? []} max={3} size="sm" className="mt-1.5 max-w-xs" />
            </Td>
            {showUnit && (
              <Td>
                {v.chapter_name}
                {v.sub_chapter_name && <span className="text-slate-500"> / {v.sub_chapter_name}</span>}
              </Td>
            )}
            <Td>{v.designation ?? "—"}{v.profession && <div className="text-xs text-slate-400">{v.profession}</div>}</Td>
            <Td>
              <div className="text-xs">{v.email ?? "—"}</div>
              <div className="text-xs">{phoneDisplay(v.phone_code, v.phone)}</div>
            </Td>
            {showRating && (
              <Td>
                <RatingStars rating={v.current_rating} size="xs" />
                {!!v.rating_count && v.rating_count > 1 && <div className="text-[11px] text-slate-400">avg {Number(v.average_rating).toFixed(1)} · {v.rating_count} ratings</div>}
              </Td>
            )}
            <Td><StatusBadge status={v.onboarding_status} /></Td>
            <Td><StatusBadge status={v.status} /></Td>
            {showEvents && (
              <Td className="text-right tabular-nums">
                <span className={v.event_count ? "font-medium text-slate-800" : "text-slate-400"} title={`Helped at ${v.event_count} event${v.event_count === 1 ? "" : "s"}`}>
                  {v.event_count}
                </span>
              </Td>
            )}
            {manageable && (
              <Td className="text-right">
                {manageable(v) && (
                  <div className="flex justify-end gap-1">
                    <EditLink href={`/volunteers/${v.id}/edit`} />
                    <VolunteerDeleteButton id={v.id} name={v.full_name} status={v.status} />
                  </div>
                )}
              </Td>
            )}
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}

/** Volunteers as grid cards (Volunteers → Grid view). */
export function VolunteerCards({
  rows,
  empty = "No volunteers yet.",
  manageable,
  showRating = false,
}: {
  rows: VolunteerListRow[];
  empty?: string;
  manageable?: (v: VolunteerListRow) => boolean;
  /** star rating on each card (internal: pass canViewRatings(user)) */
  showRating?: boolean;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <CardGrid>
      {rows.map((v) => (
        <RecordCard
          key={v.id}
          href={`/volunteers/${v.id}`}
          title={v.full_name}
          subtitle={`${v.volunteer_code} · ${v.chapter_name}${v.sub_chapter_name ? ` / ${v.sub_chapter_name}` : ""}`}
          badge={<StatusBadge status={v.status} />}
          muted={v.status === "inactive"}
          meta={
            <div className="space-y-1.5">
              {showRating && (
                <div className="flex flex-wrap items-center gap-x-2">
                  <RatingStars rating={v.current_rating} />
                  {!!v.rating_count && v.rating_count > 1 && <span className="text-xs text-slate-400">avg {Number(v.average_rating).toFixed(1)} · {v.rating_count} ratings</span>}
                </div>
              )}
              <div>{v.designation ?? v.profession ?? <span className="text-slate-400">No designation</span>}</div>
              <CategoryChips categories={v.categories ?? []} max={3} size="sm" />
              {v.leadership && <div className="text-xs text-accent-600">{v.leadership}</div>}
              {v.profile_incomplete && <Badge tone="orange">Profile incomplete</Badge>}
            </div>
          }
          stats={[{ label: v.event_count === 1 ? "event" : "events", value: v.event_count }]}
          actions={
            manageable?.(v) ? (
              <>
                <ReturnEditLink href={`/volunteers/${v.id}/edit`} iconOnly />
                <VolunteerDeleteButton id={v.id} name={v.full_name} status={v.status} />
              </>
            ) : undefined
          }
        />
      ))}
    </CardGrid>
  );
}

export function VolunteerDeleteButton({ id, name, status, redirectTo, size }: { id: string; name: string; status: string; redirectTo?: string; size?: "sm" | "md" }) {
  return (
    <DeleteButton
      url={`/api/volunteers/${id}`}
      what="volunteer"
      name={name}
      size={size}
      iconOnly={!redirectTo}
      redirectTo={redirectTo}
      note="Their program participation is removed too. Volunteers with management history or task assignments cannot be deleted."
      deactivate={status !== "inactive" ? { url: `/api/volunteers/${id}`, body: { status: "inactive" }, success: "Volunteer deactivated" } : undefined}
    />
  );
}

export function TaskTable({
  rows,
  showUnit = true,
  empty = "No tasks yet.",
  manageable,
}: {
  rows: TaskRow[];
  showUnit?: boolean;
  empty?: string;
  /** When given, rows the user may change get Edit / Delete actions. */
  manageable?: (t: TaskRow) => boolean;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Task</Th>
          {showUnit && <Th>Unit</Th>}
          <Th>Assigned to</Th>
          <Th>Priority</Th>
          <Th>Status</Th>
          <Th>Due</Th>
          {manageable && <Th className="text-right">Actions</Th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((t) => (
          <RowLink key={t.id} href={`/tasks/${t.id}`}>
            <Td>
              <Link href={`/tasks/${t.id}`} className="font-medium text-brand-700 hover:underline">{t.title}</Link>
              {t.program_name && <div className="text-xs text-slate-400">{t.program_name}</div>}
            </Td>
            {showUnit && <Td>{t.chapter_name}{t.sub_chapter_name ? ` / ${t.sub_chapter_name}` : ""}</Td>}
            <Td>{t.assignees ?? <span className="text-orange-700">Unassigned</span>}</Td>
            <Td><StatusBadge status={t.priority} /></Td>
            <Td>
              <div className="flex flex-wrap items-center gap-1">
                <StatusBadge status={t.status} />
                {t.is_overdue && <StatusBadge status="overdue" />}
              </div>
              {t.status !== "completed" && t.status !== "cancelled" && t.progress > 0 && <div className="mt-1 text-xs text-slate-400">{t.progress}% done</div>}
            </Td>
            <Td className={t.is_overdue ? "whitespace-nowrap font-medium text-red-600" : "whitespace-nowrap"}>{formatDate(t.due_date)}</Td>
            {manageable && (
              <Td className="text-right">
                {manageable(t) && (
                  <div className="flex justify-end gap-1">
                    <EditLink href={`/tasks/${t.id}/edit`} />
                    <TaskDeleteButton id={t.id} title={t.title} status={t.status} />
                  </div>
                )}
              </Td>
            )}
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}

export function TaskDeleteButton({ id, title, status, redirectTo, size }: { id: string; title: string; status: string; redirectTo?: string; size?: "sm" | "md" }) {
  return (
    <DeleteButton
      url={`/api/tasks/${id}`}
      what="task"
      name={title}
      size={size}
      iconOnly={!redirectTo}
      redirectTo={redirectTo}
      note="Its assignees and automatic history are removed too. Tasks with written progress updates cannot be deleted."
      deactivate={status !== "cancelled" && status !== "completed" ? { url: `/api/tasks/${id}`, body: { status: "cancelled" }, label: "Cancel task instead", success: "Task cancelled" } : undefined}
    />
  );
}

export function AssociationTable({ rows, manageable, showProgram = true, showUnit = true }: { rows: AssociationRow[]; manageable: (r: AssociationRow) => boolean; showProgram?: boolean; showUnit?: boolean }) {
  if (!rows.length) return <EmptyState title="No programs linked yet." />;
  return (
    <Table>
      <thead>
        <tr>
          {showProgram && <Th>Program</Th>}
          {showUnit && <Th>Unit</Th>}
          <Th className="text-right">Volunteers</Th>
          <Th>Period</Th>
          <Th>Status</Th>
          <Th className="text-right">Actions</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((a) => {
          const unit = `${a.chapter_name}${a.sub_chapter_name ? ` / ${a.sub_chapter_name}` : " (whole affiliation)"}`;
          return (
            <RowLink key={a.id} href={`/programs/${a.program_id}`} className={a.is_active ? undefined : "text-slate-500"}>
              {showProgram && <Td><Link href={`/programs/${a.program_id}`} className="font-medium text-brand-700 hover:underline">{a.program_name}</Link></Td>}
              {showUnit && (
                <Td>
                  <Link href={a.sub_chapter_id ? `/sub-chapters/${a.sub_chapter_id}` : `/chapters/${a.chapter_id}`} className="hover:underline">{unit}</Link>
                </Td>
              )}
              <Td className="text-right tabular-nums">{a.volunteers}</Td>
              <Td className="whitespace-nowrap text-xs">
                {formatDate(a.start_date)} – {a.end_date ? formatDate(a.end_date) : "present"}
                {a.notes && <div className="line-clamp-1 max-w-[14rem] text-slate-400">{a.notes}</div>}
              </Td>
              <Td>{a.is_active ? <Badge tone="green">Active</Badge> : <Badge>Ended</Badge>}</Td>
              <Td className="text-right">
                {manageable(a) && (
                  <div className="flex justify-end gap-1">
                    <EditProgramLinkButton id={a.id} unit={`${a.program_name} · ${unit}`} startDate={a.start_date} endDate={a.end_date} notes={a.notes} />
                    <ActionButton
                      url={`/api/program-associations/${a.id}`}
                      body={{ is_active: !a.is_active }}
                      size="sm"
                      label={a.is_active ? "End link" : "Re-activate"}
                      success={a.is_active ? "Program link ended" : "Program link re-activated"}
                      confirm={a.is_active ? { title: "End this program link?", message: `${a.program_name} will no longer be shown as active for this unit. The history is kept.`, confirmLabel: "End link", danger: true } : undefined}
                    />
                    <DeleteButton
                      url={`/api/program-associations/${a.id}`}
                      what="program link"
                      name={`${a.program_name} · ${unit}`}
                      iconOnly
                      note="Use “End link” instead if the unit stopped supporting the program; deleting removes the link from its history."
                    />
                  </div>
                )}
              </Td>
            </RowLink>
          );
        })}
      </tbody>
    </Table>
  );
}

export function ActivityList({ items }: { items: { id: number; summary: string; user_email: string | null; created_at: string }[] }) {
  if (!items.length) return <EmptyState title="No activity recorded yet." />;
  return (
    <ol className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 text-sm">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-400" />
          <div>
            <p className="text-slate-800">{a.summary}</p>
            <p className="text-xs text-slate-500">{formatDateTime(a.created_at)}{a.user_email ? ` · ${a.user_email}` : ""}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
