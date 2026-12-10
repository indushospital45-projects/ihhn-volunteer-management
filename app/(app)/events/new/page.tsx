import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { eventChapterOptions } from "@/lib/data/events";
import { safeReturnTo } from "@/lib/format";
import { uuidParam } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { EventForm } from "@/components/forms/event-form";

export const metadata = { title: "Add event" };

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ returnTo?: string; sub?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const chapters = await eventChapterOptions(user);
  if (!chapters.length) redirect("/events");
  const sub = uuidParam(sp.sub);
  return (
    <>
      <PageHeader breadcrumbs={[{ label: "Events", href: "/events" }, { label: "Add event" }]} title="Add event" />
      <EventForm chapters={chapters} initial={sub && chapters.some((c) => c.id === sub) ? { sub_chapter_id: sub } : undefined} returnTo={safeReturnTo(sp.returnTo)} />
    </>
  );
}
