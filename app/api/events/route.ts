import { route, parseJson, forbidden, notFound } from "@/lib/api";
import { eventSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";
import { checkEventCapacity, EVENT_FIELDS } from "@/lib/event-rules";
import { setEventSponsors, setTicketCategories } from "@/lib/data/events";

export const POST = route(async ({ req, user }) => {
  const d = await parseJson(req, eventSchema);
  const unit = await queryOne<{ chapter_id: string; name: string }>("SELECT chapter_id, name FROM sub_chapters WHERE id = $1", [d.sub_chapter_id]);
  if (!unit) throw notFound("Chapter");
  // Admins: everywhere. Affiliation Lead: chapters of their affiliation. Chapter Lead: their own chapter.
  if (!canManageUnit(user, unit.chapter_id, d.sub_chapter_id)) throw forbidden("You can only add events to chapters you manage.");
  checkEventCapacity(d.total_attended, d.venue_capacity, d.confirm_over_capacity, d.admin_notes);

  return transaction(async (client) => {
    const values = EVENT_FIELDS.map((k) => d[k] ?? null);
    const row = await queryOne<{ id: string }>(
      `INSERT INTO events (chapter_id, ${EVENT_FIELDS.join(", ")}, created_by, updated_by)
       VALUES ($1, ${EVENT_FIELDS.map((_, i) => `$${i + 2}`).join(", ")}, $${EVENT_FIELDS.length + 2}, $${EVENT_FIELDS.length + 2})
       RETURNING id`,
      [unit.chapter_id, ...values, user.id],
      client,
    );
    const tickets = await setTicketCategories(client, row!.id, d.ticket_categories);
    const sponsors = await setEventSponsors(client, row!.id, d.sponsors);
    await audit(
      user,
      { action: "create", entityType: "event", entityId: row!.id, chapterId: unit.chapter_id, subChapterId: d.sub_chapter_id, summary: `Added event ${d.event_name} (chapter ${unit.name})`, changes:
          tickets || sponsors
            ? { ...(tickets ? { ticket_categories: { from: null, to: tickets } } : {}), ...(sponsors ? { sponsors: { from: null, to: sponsors } } : {}) }
            : null,
      },
      client,
    );
    return { id: row!.id };
  });
});
