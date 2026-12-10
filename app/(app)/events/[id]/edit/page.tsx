import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { eventChapterOptions, eventSponsors, getEvent, ticketCategories } from "@/lib/data/events";
import { canManageUnit } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { EventForm } from "@/components/forms/event-form";

export const metadata = { title: "Edit event" };

export default async function EditEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const e = await getEvent(user, id);
  if (!e) notFound();
  if (!canManageUnit(user, e.chapter_id, e.sub_chapter_id)) redirect(`/events/${id}`);
  const chapters = await eventChapterOptions(user);
  // keep the current chapter selectable even if it was deactivated
  if (!chapters.some((c) => c.id === e.sub_chapter_id)) chapters.unshift({ id: e.sub_chapter_id, name: e.sub_chapter_name, parent: e.chapter_name });
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Events", href: "/events" }, { label: e.event_name, href: `/events/${id}` }, { label: "Edit" }]}
        title={`Edit ${e.event_name}`}
        description={`Chapter ${e.sub_chapter_name} · ${e.chapter_name}`}
      />
      <EventForm initial={{ ...e, ticket_categories: await ticketCategories([id]), sponsors: await eventSponsors([id]) }} chapters={chapters} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
