import { routeWithId, parseJson, forbidden, notFound } from "@/lib/api";
import { eventPatchSchema } from "@/lib/validation";
import { canManageUnit } from "@/lib/permissions";
import { query, queryOne, SqlBuilder, transaction } from "@/lib/db";
import { audit, diff } from "@/lib/audit";
import { checkEventCapacity, EVENT_FIELDS } from "@/lib/event-rules";
import { setEventSponsors, setTicketCategories } from "@/lib/data/events";

type Before = Record<string, unknown> & {
  chapter_id: string;
  sub_chapter_id: string;
  event_name: string;
  venue_capacity: number | null;
  total_attended: number | null;
  admin_notes: string | null;
};

async function load(id: string): Promise<Before> {
  const row = await queryOne<Before>(`SELECT chapter_id, ${EVENT_FIELDS.join(", ")} FROM events WHERE id = $1`, [id]);
  if (!row) throw notFound("Event");
  return row;
}

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const { confirm_over_capacity, ticket_categories, sponsors, ...d } = await parseJson(req, eventPatchSchema);
  const before = await load(id);
  if (!canManageUnit(user, before.chapter_id, before.sub_chapter_id)) throw forbidden("You can only edit events of chapters you manage.");

  let chapterId = before.chapter_id;
  if (d.sub_chapter_id && d.sub_chapter_id !== before.sub_chapter_id) {
    const unit = await queryOne<{ chapter_id: string }>("SELECT chapter_id FROM sub_chapters WHERE id = $1", [d.sub_chapter_id]);
    if (!unit) throw notFound("Chapter");
    if (!canManageUnit(user, unit.chapter_id, d.sub_chapter_id)) throw forbidden("You cannot move an event to a chapter you do not manage.");
    chapterId = unit.chapter_id;
  }
  const attended = d.total_attended !== undefined ? d.total_attended : before.total_attended;
  const capacity = d.venue_capacity !== undefined ? d.venue_capacity : before.venue_capacity;
  const notes = d.admin_notes !== undefined ? d.admin_notes : before.admin_notes;
  checkEventCapacity(attended, capacity, confirm_over_capacity, notes);

  await transaction(async (client) => {
    const b = new SqlBuilder();
    const sets = EVENT_FIELDS.filter((k) => d[k] !== undefined).map((k) => `${k} = ${b.p(d[k])}`);
    sets.push(`chapter_id = ${b.p(chapterId)}`, `updated_by = ${b.p(user.id)}`);
    await query(`UPDATE events SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params, client);
    const tickets = ticket_categories ? await setTicketCategories(client, id, ticket_categories) : null;
    const changes: Record<string, unknown> = diff(before, d as Record<string, unknown>);
    if (tickets) changes.ticket_categories = { from: null, to: tickets };
    // Sponsors (only when sent): rows keep their id, so unchanged sponsors are updated in place
    const sponsorChanges = sponsors ? await setEventSponsors(client, id, sponsors) : null;
    if (sponsorChanges) changes.sponsors = { from: null, to: sponsorChanges };
    await audit(
      user,
      {
        action: "update",
        entityType: "event",
        entityId: id,
        chapterId,
        subChapterId: d.sub_chapter_id ?? before.sub_chapter_id,
        summary: `Updated event ${d.event_name ?? before.event_name}`,
        changes,
      },
      client,
    );
  });
  return { ok: true };
});

export const DELETE = routeWithId(async ({ user, id }) => {
  const before = await load(id);
  if (!canManageUnit(user, before.chapter_id, before.sub_chapter_id)) throw forbidden("You can only delete events of chapters you manage.");
  await transaction(async (client) => {
    // volunteer tags of the event are removed with it (ON DELETE CASCADE); the count is kept in the audit log
    const tags = (await client.query<{ n: number }>("SELECT count(*)::int AS n FROM event_volunteers WHERE event_id = $1", [id])).rows[0]?.n ?? 0;
    await client.query("DELETE FROM events WHERE id = $1", [id]);
    await audit(
      user,
      {
        action: "delete",
        entityType: "event",
        entityId: id,
        chapterId: before.chapter_id,
        subChapterId: before.sub_chapter_id,
        summary: `Deleted event ${before.event_name}${tags ? ` (and its ${tags} volunteer tag${tags === 1 ? "" : "s"})` : ""}`,
      },
      client,
    );
  });
  return { ok: true };
});
