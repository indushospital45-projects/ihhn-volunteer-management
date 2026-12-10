import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSubChapter } from "@/lib/data/units";
import { canManageUnit } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { PageHeader } from "@/components/ui";
import { EventForm } from "@/components/forms/event-form";

export const metadata = { title: "Add event" };

/** Add an event to one chapter (the chapter is fixed). */
export default async function NewChapterEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const sub = await getSubChapter(user, id);
  if (!sub) notFound();
  if (!canManageUnit(user, sub.chapter_id, id)) redirect(`/sub-chapters/${id}?tab=events`);
  return (
    <>
      <PageHeader
        breadcrumbs={[
          { label: "Affiliations & Chapters", href: "/chapters" },
          { label: sub.chapter_name, href: `/chapters/${sub.chapter_id}` },
          { label: sub.name, href: `/sub-chapters/${id}?tab=events` },
          { label: "Add event" },
        ]}
        title="Add event"
        description={`Chapter ${sub.name} · ${sub.chapter_name}`}
      />
      <EventForm
        chapters={[{ id, name: sub.name, parent: sub.chapter_name }]}
        initial={{ sub_chapter_id: id }}
        returnTo={safeReturnTo(sp.returnTo) ?? `/sub-chapters/${id}?tab=events`}
      />
    </>
  );
}
