import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { eventSponsors, getEvent, groupSponsors, ticketCategories } from "@/lib/data/events";
import { recentActivity } from "@/lib/data/analytics";
import { volunteersForEvent } from "@/lib/data/event-volunteers";
import { canManageUnit, canRateVolunteer, canViewAdminNotes, canViewRatings, canWrite, isOwnVolunteerRecord } from "@/lib/permissions";
import { eventRatings } from "@/lib/data/ratings";
import { RatingStars } from "@/components/rating";
import { QuickEventRating } from "@/components/forms/rating-form";
import { money, overCapacity } from "@/lib/constants";
import { formatDate, formatDateTime, phoneDisplay } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, Card, DetailList, EmptyState, LinkButton, PageHeader, ProgressBar, StatCard, StatusBadge, Table, Tabs, Td, Th } from "@/components/ui";
import { ActivityList } from "@/components/tables";
import { EventActions, attendanceText } from "@/components/event-views";
import { ActionButton } from "@/components/client/action-button";

export const metadata = { title: "Event" };

const multiline = (s: string | null) => (s ? <span className="whitespace-pre-line">{s}</span> : "—");

export default async function EventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const e = await getEvent(user, id);
  if (!e) notFound();
  const tab = sp.tab === "volunteers" ? "volunteers" : "overview";
  // volunteers tagged on the event: only those in the user's scope are listed, the others are counted
  const tagged = await volunteersForEvent(user, id);
  const taggedTotal = tagged.people.length + tagged.hidden;
  // star ratings are internal (hidden from Viewers): overall rating and the latest rating given for this event
  const showRatings = canViewRatings(user);
  const forEvent = tab === "volunteers" ? await eventRatings(user, id) : new Map<string, number>();

  const attendancePct = e.total_attended !== null && e.venue_capacity ? Math.round((e.total_attended / e.venue_capacity) * 1000) / 10 : null;
  const collectedPct = e.funds_collected !== null && e.amount_pledged ? Math.round((e.funds_collected / e.amount_pledged) * 1000) / 10 : null;
  const outstanding = e.amount_pledged !== null ? Math.max(0, e.amount_pledged - (e.funds_collected ?? 0)) : null;
  const sponsorGroups = groupSponsors(await eventSponsors([id]));
  const over = overCapacity(e.total_attended, e.venue_capacity);
  const history = await recentActivity(user, { entityType: "event", entityId: id, eventTagsOf: id, limit: 30 });
  const cats = await ticketCategories([id]);

  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Events", href: "/events" },
          { label: e.sub_chapter_name, href: `/sub-chapters/${e.sub_chapter_id}?tab=events` },
          { label: e.event_name },
        ]}
        title={e.event_name}
        description={
          <>
            {formatDate(e.event_date)} · Chapter{" "}
            <Link href={`/sub-chapters/${e.sub_chapter_id}`} className="text-brand-700 hover:underline">{e.sub_chapter_name}</Link>
            {" · "}
            <Link href={`/chapters/${e.chapter_id}`} className="text-brand-700 hover:underline">{e.chapter_name}</Link>
          </>
        }
        actions={<EventActions user={user} e={e} redirectTo={`/sub-chapters/${e.sub_chapter_id}?tab=events`} />}
      />
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: `/events/${id}` },
          { key: "volunteers", label: "Volunteers", href: `/events/${id}?tab=volunteers`, count: taggedTotal },
        ]}
      />

      {tab === "volunteers" ? (
        <Card
          title={`Volunteers at this event (${taggedTotal})`}
          actions={canWrite(user) ? <LinkButton href={`/events/${id}/volunteers/new`} size="sm">Add volunteers</LinkButton> : undefined}
        >
          {tagged.people.length === 0 ? (
            tagged.hidden ? null : (
              <EmptyState
                title="No volunteers tagged yet"
                description={canWrite(user) ? "Use “Add volunteers” to tag the people who helped at this event, or tag events on a volunteer's profile." : "Volunteers tagged on this event appear here."}
              />
            )
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Volunteer</Th>
                  <Th>Role at event</Th>
                  {showRatings && <Th>Rating for this event</Th>}
                  {showRatings && <Th>Overall rating</Th>}
                  <Th>Affiliation / Chapter</Th>
                  <Th>Contact</Th>
                  {canWrite(user) && <Th className="text-right">Actions</Th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tagged.people.map((p) => (
                  <tr key={p.volunteer_id}>
                    <Td>
                      <Link href={`/volunteers/${p.volunteer_id}`} className="font-medium text-brand-700 hover:underline">{p.full_name}</Link>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        {p.volunteer_code}
                        {p.status !== "active" && <StatusBadge status={p.status} />}
                      </div>
                    </Td>
                    <Td>{p.role_at_event ?? "—"}</Td>
                    {showRatings && (
                      <Td className="whitespace-nowrap">
                        {canRateVolunteer(user, p.chapter_id, p.sub_chapter_id) && !isOwnVolunteerRecord(user, p.email) ? (
                          <QuickEventRating volunteerId={p.volunteer_id} eventId={id} name={p.full_name} current={forEvent.get(p.volunteer_id) ?? null} />
                        ) : (
                          <RatingStars rating={forEvent.get(p.volunteer_id) ?? null} size="xs" />
                        )}
                      </Td>
                    )}
                    {showRatings && (
                      <Td className="whitespace-nowrap">
                        <RatingStars rating={p.current_rating} size="xs" />
                        {!!p.rating_count && <div className="text-[11px] text-slate-400">avg {Number(p.average_rating).toFixed(1)} · {p.rating_count} rating{p.rating_count === 1 ? "" : "s"}</div>}
                      </Td>
                    )}
                    <Td>
                      {p.chapter_name}
                      {p.sub_chapter_name && <span className="text-slate-500"> / {p.sub_chapter_name}</span>}
                    </Td>
                    <Td>
                      <div className="text-xs">{p.email ? <a href={`mailto:${p.email}`} className="hover:underline">{p.email}</a> : "—"}</div>
                      <div className="text-xs">{phoneDisplay(p.phone_code, p.phone)}</div>
                    </Td>
                    {canWrite(user) && (
                      <Td className="text-right">
                        {canManageUnit(user, p.chapter_id, p.sub_chapter_id) && (
                          <ActionButton
                            url={`/api/events/${id}/volunteers?volunteer=${p.volunteer_id}`}
                            method="DELETE"
                            label="Remove"
                            size="sm"
                            variant="ghost"
                            success="Volunteer removed from the event"
                            confirm={{
                              title: `Remove ${p.full_name} from ${e.event_name}?`,
                              message: "Only the tag is removed; the volunteer and the event are not changed.",
                              confirmLabel: "Remove",
                              danger: true,
                            }}
                          />
                        )}
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {tagged.hidden > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              {tagged.hidden} more volunteer{tagged.hidden === 1 ? " is" : "s are"} tagged from outside your affiliation or chapter.
            </p>
          )}
        </Card>
      ) : (
      <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Attended / capacity" value={attendanceText(e)} hint={attendancePct !== null ? `${attendancePct}% of capacity` : "Capacity not set"} tone={over ? "warn" : "default"} />
        <StatCard label="Amount pledged" value={money(e.amount_pledged, e.currency)} />
        <StatCard
          label="Funds collected"
          value={money(e.funds_collected, e.currency)}
          hint={e.funds_collected_as_of ? `Collected till ${formatDate(e.funds_collected_as_of)}` : undefined}
          tone={collectedPct !== null && collectedPct >= 100 ? "good" : "default"}
        />
        <StatCard
          label="Ticket revenue"
          value={money(e.ticket_revenue, e.currency)}
          hint={`${e.tickets_sold.toLocaleString("en-US")} sold${e.tickets_available !== null ? ` of ${e.tickets_available.toLocaleString("en-US")} available` : ""}`}
        />
        <StatCard
          label="Total sponsorship"
          value={money(e.total_sponsorship, e.currency)}
          hint={`${e.sponsors_count} sponsor${e.sponsors_count === 1 ? "" : "s"}`}
        />
        <StatCard label="Pledged vs collected" value={collectedPct !== null ? `${collectedPct}%` : "—"} hint={outstanding !== null ? `${money(outstanding, e.currency)} outstanding` : "No pledges recorded"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Event details" className="lg:col-span-2">
          <DetailList
            items={[
              { label: "Event Name", value: e.event_name },
              { label: "Date", value: formatDate(e.event_date) },
              { label: "Venue", value: e.venue ?? "—" },
              { label: "Ticket Prices", value: e.ticket_prices ?? "—" },
              { label: "Celebrity Guests", value: multiline(e.celebrity_guests) },
              { label: "Venue Capacity", value: e.venue_capacity?.toLocaleString("en-US") ?? "—" },
              {
                label: "Total Attended",
                value: (
                  <span className="flex items-center gap-2">
                    {e.total_attended?.toLocaleString("en-US") ?? "—"}
                    {over && <Badge tone="orange">Above capacity</Badge>}
                  </span>
                ),
              },
              { label: "Amount Pledged", value: money(e.amount_pledged, e.currency) },
              {
                label: "Funds Collected",
                value: (
                  <>
                    {money(e.funds_collected, e.currency)}
                    {e.funds_collected_as_of && <span className="text-slate-500"> (collected till {formatDate(e.funds_collected_as_of)})</span>}
                  </>
                ),
              },
              { label: "Amount Received from Tickets", value: <>{money(e.ticket_revenue, e.currency)} <span className="text-slate-500">(calculated from the ticket categories)</span></> },
              { label: "Total sponsorship", value: <>{money(e.total_sponsorship, e.currency)} <span className="text-slate-500">(sum of the sponsor amounts)</span></> },
              { label: "Currency", value: e.currency },
            ]}
          />
        </Card>
        <div className="space-y-6">
          <Card title="Attendance">
            {attendancePct !== null ? (
              <>
                <ProgressBar value={Math.min(100, attendancePct)} tone={over ? "warn" : "brand"} showLabel={false} />
                <p className="mt-2 text-sm text-slate-600">{attendancePct}% of the venue capacity</p>
              </>
            ) : (
              <p className="text-sm text-slate-500">Enter the venue capacity and total attended to see the attendance %.</p>
            )}
          </Card>
          <Card title="Pledged vs collected">
            {collectedPct !== null ? (
              <>
                <ProgressBar value={Math.min(100, collectedPct)} tone={collectedPct >= 100 ? "good" : "brand"} showLabel={false} />
                <p className="mt-2 text-sm text-slate-600">
                  {collectedPct}% of the pledged amount collected{outstanding ? ` · ${money(outstanding, e.currency)} outstanding` : ""}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">No pledged amount recorded.</p>
            )}
          </Card>
          {canViewAdminNotes(user) && (
            <Card title="Admin Notes">
              <p className="text-sm text-slate-700">{multiline(e.admin_notes)}</p>
              <p className="mt-2 text-xs text-slate-400">Internal – hidden from read-only users.</p>
            </Card>
          )}
        </div>
      </div>

      <div className="mt-6">
        <Card title={`Sponsors (${e.sponsors_count})`}>
          {sponsorGroups.length === 0 ? (
            <p className="text-sm text-slate-500">No sponsors recorded yet.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Sponsor</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </thead>
              {sponsorGroups.map((g) => (
                <tbody key={g.category} className="divide-y divide-slate-100 border-t border-slate-200">
                  <tr className="bg-slate-50/80">
                    <th scope="rowgroup" colSpan={2} className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                      {g.category} <span className="font-normal normal-case text-slate-400">({g.sponsors.length})</span>
                    </th>
                  </tr>
                  {g.sponsors.map((sp) => (
                    <tr key={sp.id}>
                      <Td className="pl-8 font-medium">{sp.sponsor_name}</Td>
                      <Td className="text-right tabular-nums">{sp.amount !== null ? money(sp.amount, e.currency) : <span className="text-slate-400">—</span>}</Td>
                    </tr>
                  ))}
                  <tr>
                    <Td className="pl-8 text-slate-500">Subtotal {g.category}</Td>
                    <Td className="text-right font-medium tabular-nums">{money(g.subtotal, e.currency)}</Td>
                  </tr>
                </tbody>
              ))}
              <tfoot>
                <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
                  <Td>Total sponsorship</Td>
                  <Td className="text-right tabular-nums">{money(e.total_sponsorship, e.currency)}</Td>
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title={`Ticket Categories (${cats.length})`}>
          {cats.length === 0 ? (
            <p className="text-sm text-slate-500">No ticket categories recorded yet.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th className="text-right">Price</Th>
                  <Th className="text-right">Available</Th>
                  <Th className="text-right">Sold</Th>
                  <Th className="text-right">Total</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cats.map((c) => (
                  <tr key={c.id}>
                    <Td className="font-medium">{c.name}</Td>
                    <Td className="text-right tabular-nums">{money(c.price, e.currency)}</Td>
                    <Td className="text-right tabular-nums">{c.quantity_available?.toLocaleString("en-US") ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{c.quantity_sold.toLocaleString("en-US")}</Td>
                    <Td className="text-right tabular-nums">{money(c.total, e.currency)}</Td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold text-slate-900">
                  <Td>Total</Td>
                  <Td />
                  <Td className="text-right tabular-nums">{e.tickets_available?.toLocaleString("en-US") ?? "—"}</Td>
                  <Td className="text-right tabular-nums">{e.tickets_sold.toLocaleString("en-US")}</Td>
                  <Td className="text-right tabular-nums">{money(e.ticket_revenue, e.currency)}</Td>
                </tr>
              </tfoot>
            </Table>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title="History">
          <ActivityList items={history} />
          <p className="mt-3 text-xs text-slate-400">
            Added {formatDateTime(e.created_at)}{e.created_by_name ? ` by ${e.created_by_name}` : ""} · last updated {formatDateTime(e.updated_at)}
          </p>
        </Card>
      </div>
      </>
      )}
    </>
  );
}
