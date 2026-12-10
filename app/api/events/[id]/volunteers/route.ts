import { routeWithId, parseJson, forbidden, notFound, badRequest } from "@/lib/api";
import { eventVolunteersAddSchema } from "@/lib/validation";
import { canWrite } from "@/lib/permissions";
import { transaction } from "@/lib/db";
import { UUID_RE } from "@/lib/page-helpers";
import { addVolunteersToEvent, loadEventForTagging, removeVolunteerFromEvent } from "@/lib/data/event-volunteers";

/**
 * Tags several volunteers on an event at once ("Add volunteers" on the event page).
 * The event must be in the user's scope and every volunteer in a unit the user manages. Viewers: read-only.
 */
export const POST = routeWithId(async ({ req, user, id }) => {
  if (!canWrite(user)) throw forbidden();
  const d = await parseJson(req, eventVolunteersAddSchema);
  return transaction(async (client) => {
    const event = await loadEventForTagging(client, user, id);
    if (!event) throw notFound("Event");
    const r = await addVolunteersToEvent(client, user, event, d.volunteers);
    return { ok: true, added: r.added, changed: r.changed };
  });
});

/** Removes one volunteer from an event: DELETE /api/events/{id}/volunteers?volunteer={volunteerId}. */
export const DELETE = routeWithId(async ({ req, user, id }) => {
  if (!canWrite(user)) throw forbidden();
  const volunteerId = req.nextUrl.searchParams.get("volunteer") ?? "";
  if (!UUID_RE.test(volunteerId)) throw badRequest("Choose a volunteer to remove.");
  return transaction(async (client) => {
    const event = await loadEventForTagging(client, user, id);
    if (!event) throw notFound("Event");
    if (!(await removeVolunteerFromEvent(client, user, event, volunteerId))) throw notFound("Tag");
    return { ok: true };
  });
});
