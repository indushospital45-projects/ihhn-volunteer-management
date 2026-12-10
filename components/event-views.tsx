// Event lists (chapter "Events" tab and the Events page) with permission-aware Edit / Delete.
import Link from "next/link";
import type { EventRow, EventTotals } from "@/lib/data/events";
import { canManageUnit, type SessionUser } from "@/lib/permissions";
import { money, overCapacity } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Badge, EmptyState, StatCard, Table, Td, Th } from "./ui";
import { RowLink } from "./client/row-link";
import { DeleteButton } from "./client/action-button";
import { EditLink } from "./client/edit-link";

export function attendanceText(e: Pick<EventRow, "total_attended" | "venue_capacity">): string {
  const a = e.total_attended === null ? "—" : e.total_attended.toLocaleString("en-US");
  const c = e.venue_capacity === null ? "—" : e.venue_capacity.toLocaleString("en-US");
  return `${a} / ${c}`;
}

export function EventActions({ user, e, compact, redirectTo }: { user: SessionUser; e: EventRow; compact?: boolean; redirectTo?: string }) {
  if (!canManageUnit(user, e.chapter_id, e.sub_chapter_id)) return null;
  return (
    <>
      <EditLink href={`/events/${e.id}/edit`} iconOnly={compact} />
      <DeleteButton url={`/api/events/${e.id}`} what="event" name={e.event_name} iconOnly={compact} redirectTo={redirectTo} />
    </>
  );
}

export function EventTable({ user, rows, showUnit = true, empty = "No events yet." }: { user: SessionUser; rows: EventRow[]; showUnit?: boolean; empty?: string }) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Event</Th>
          <Th>Date</Th>
          {showUnit && <Th>Chapter</Th>}
          <Th>Venue</Th>
          <Th className="text-right">Attended / capacity</Th>
          <Th className="text-right">Tickets sold</Th>
          <Th className="text-right">Ticket revenue</Th>
          <Th className="text-right">Sponsorship</Th>
          <Th className="text-right">Funds collected</Th>
          <Th className="text-right">Actions</Th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((e) => (
          <RowLink key={e.id} href={`/events/${e.id}`}>
            <Td><Link href={`/events/${e.id}`} className="font-medium text-brand-700 hover:underline">{e.event_name}</Link></Td>
            <Td className="whitespace-nowrap">{formatDate(e.event_date)}</Td>
            {showUnit && (
              <Td>
                <span className="block">{e.sub_chapter_name}</span>
                <span className="block text-xs text-slate-500">{e.chapter_name}</span>
              </Td>
            )}
            <Td>{e.venue ?? "—"}</Td>
            <Td className="whitespace-nowrap text-right tabular-nums">
              {attendanceText(e)} {overCapacity(e.total_attended, e.venue_capacity) && <Badge tone="orange">over</Badge>}
            </Td>
            <Td className="whitespace-nowrap text-right tabular-nums" >
              {e.tickets_sold.toLocaleString("en-US")}
              {e.tickets_available !== null && <span className="text-slate-400"> / {e.tickets_available.toLocaleString("en-US")}</span>}
              <div className="text-xs text-slate-400">{e.ticket_categories_count} categor{e.ticket_categories_count === 1 ? "y" : "ies"}</div>
            </Td>
            <Td className="whitespace-nowrap text-right tabular-nums">{money(e.ticket_revenue, e.currency)}</Td>
            <Td className="whitespace-nowrap text-right tabular-nums">
              {money(e.total_sponsorship, e.currency)}
              <div className="text-xs text-slate-400">{e.sponsors_count} sponsor{e.sponsors_count === 1 ? "" : "s"}</div>
            </Td>
            <Td className="whitespace-nowrap text-right tabular-nums">{money(e.funds_collected, e.currency)}</Td>
            <Td className="text-right"><div className="flex justify-end gap-1"><EventActions user={user} e={e} compact /></div></Td>
          </RowLink>
        ))}
      </tbody>
    </Table>
  );
}

/** "USD 12,500.00 · CAD 4,000.00" – totals are never added up across currencies. */
export function MoneyByCurrency({
  rows,
  field,
}: {
  rows: { currency: string; pledged: number; collected: number; tickets: number; sponsorship: number }[];
  field: "pledged" | "collected" | "tickets" | "sponsorship";
}) {
  const shown = rows.filter((r) => Number(r[field]) > 0);
  if (!shown.length) return <>0</>;
  return (
    <span className="flex flex-col gap-0.5">
      {shown.map((r) => (
        <span key={r.currency} className="block text-[18px] leading-tight">{money(r[field], r.currency)}</span>
      ))}
    </span>
  );
}

/**
 * Event overview row: events, total attended, pledged, collected, tickets sold, ticket revenue and total sponsorship.
 * Money is shown per currency. Used on the Events page, each chapter's Events tab and the Events report.
 */
export function EventKpis({ totals }: { totals: EventTotals }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7">
      <StatCard label="Events" value={totals.events} />
      <StatCard label="Total attended" value={totals.attended.toLocaleString("en-US")} />
      <StatCard label="Total pledged" value={<MoneyByCurrency rows={totals.byCurrency} field="pledged" />} />
      <StatCard label="Total collected" value={<MoneyByCurrency rows={totals.byCurrency} field="collected" />} />
      <StatCard label="Tickets sold" value={totals.ticketsSold.toLocaleString("en-US")} />
      <StatCard label="Ticket revenue" value={<MoneyByCurrency rows={totals.byCurrency} field="tickets" />} />
      <StatCard label="Total sponsorship" value={<MoneyByCurrency rows={totals.byCurrency} field="sponsorship" />} />
    </div>
  );
}
