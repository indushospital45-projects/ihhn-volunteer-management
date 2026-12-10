import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEvent } from "@/lib/data/events";
import { volunteerTagOptions } from "@/lib/data/event-volunteers";
import { canWrite } from "@/lib/permissions";
import { formatDate } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { EventVolunteersForm } from "@/components/forms/event-volunteers-form";

export const metadata = { title: "Add volunteers to event" };

export default async function AddEventVolunteersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  // the event must be in the user's scope (getEvent is scoped); viewers are read-only
  const e = await getEvent(user, id);
  if (!e) notFound();
  if (!canWrite(user)) redirect(`/events/${id}?tab=volunteers`);
  const options = await volunteerTagOptions(user, id);
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Events", href: "/events" },
          { label: e.event_name, href: `/events/${id}` },
          { label: "Volunteers", href: `/events/${id}?tab=volunteers` },
          { label: "Add" },
        ]}
        title={`Add volunteers – ${e.event_name}`}
        description={`${formatDate(e.event_date)} · Chapter ${e.sub_chapter_name} · ${e.chapter_name}`}
      />
      <EventVolunteersForm
        eventId={id}
        options={options.map((o) => ({
          id: o.id,
          title: o.status === "inactive" ? `${o.name} (inactive)` : o.name,
          detail: `${o.code} · ${o.unit}`,
          muted: o.status === "inactive",
        }))}
      />
    </>
  );
}
