import { requireUser } from "@/lib/auth";
import { eventChapterOptions, eventTotals, listEvents } from "@/lib/data/events";
import { getUnitOptions } from "@/lib/data/units";
import { dateParam, strParam, uuidParam } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";
import { EditLink } from "@/components/client/edit-link";
import { EventKpis, EventTable } from "@/components/event-views";

export const metadata = { title: "Events" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const f = {
    q: strParam(sp.q),
    chapterId: uuidParam(sp.chapter),
    subChapterId: uuidParam(sp.sub),
    from: dateParam(sp.from),
    to: dateParam(sp.to),
  };
  const rows = await listEvents(user, f, 1000);
  const totals = await eventTotals(user, f);
  const units = await getUnitOptions(user, "read");
  const canAdd = (await eventChapterOptions(user)).length > 0;

  return (
    <>
      <PageHeader
        title="Events"
        description="Events held by the chapters you can see. Open an event for all of its details."
        actions={
          <>
            <ExportButton entity="events" />
            {canAdd && <EditLink href="/events/new" create label="Add event" size="md" />}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Event, venue, guest or sponsor…" },
          { name: "chapter", label: "Affiliations", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
          { name: "from", label: "Date from", type: "date" },
          { name: "to", label: "Date to", type: "date" },
        ]}
      />
      <EventKpis totals={totals} />
      <EventTable user={user} rows={rows} empty="No events match these filters." />
      {rows.length >= 1000 && <p className="mt-3 text-xs text-slate-500">Showing the first 1,000 events. Narrow the filters or export to see all.</p>}
    </>
  );
}
