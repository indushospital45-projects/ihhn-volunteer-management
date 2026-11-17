import { routeWithId, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { boardMemberPatchSchema } from "@/lib/validation";
import { canManageChapter } from "@/lib/permissions";
import { queryOne, SqlBuilder, transaction } from "@/lib/db";
import { audit, diff } from "@/lib/audit";

const FIELDS = [
  "chapter_id", "full_name", "position", "email", "phone_code", "phone", "city", "profession", "organization",
  "linkedin_url", "bio", "expertise", "term_start", "term_end", "status", "sort_order", "notes",
] as const;

type Before = Record<string, unknown> & { chapter_id: string; full_name: string; term_start: string | null; term_end: string | null };

export const PATCH = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, boardMemberPatchSchema);
  const before = await queryOne<Before>(`SELECT ${FIELDS.join(", ")} FROM board_members WHERE id = $1`, [id]);
  if (!before) throw notFound("Board member");
  if (!canManageChapter(user, before.chapter_id)) throw forbidden("Only the chapter lead or an administrator can manage board members.");
  if (d.chapter_id && d.chapter_id !== before.chapter_id && !canManageChapter(user, d.chapter_id)) {
    throw forbidden("You cannot move a board member to a chapter you do not manage.");
  }
  const start = d.term_start !== undefined ? d.term_start : before.term_start;
  const end = d.term_end !== undefined ? d.term_end : before.term_end;
  if (start && end && end < start) throw new ApiError(422, "Term end cannot be before term start.", { term_end: "Before term start" });

  const b = new SqlBuilder();
  const sets = FIELDS.filter((k) => d[k] !== undefined).map((k) => `${k} = ${b.p(d[k])}`);
  sets.push(`updated_by = ${b.p(user.id)}`);
  await transaction(async (client) => {
    await client.query(`UPDATE board_members SET ${sets.join(", ")} WHERE id = ${b.p(id)}`, b.params);
    const changes = diff(before, d as Record<string, unknown>);
    await audit(
      user,
      { action: "update", entityType: "board_member", entityId: id, chapterId: d.chapter_id ?? before.chapter_id, summary: `Updated board member ${d.full_name ?? before.full_name}`, changes },
      client,
    );
  });
  return { ok: true };
});

// Board members have no dependent records, so a delete is always possible; status "former" keeps them in the board history.
export const DELETE = routeWithId(async ({ user, id }) => {
  const m = await queryOne<{ chapter_id: string; full_name: string; position: string }>("SELECT chapter_id, full_name, position FROM board_members WHERE id = $1", [id]);
  if (!m) throw notFound("Board member");
  if (!canManageChapter(user, m.chapter_id)) throw forbidden("Only the chapter lead or an administrator can manage board members.");
  await transaction(async (client) => {
    await client.query("DELETE FROM board_members WHERE id = $1", [id]);
    await audit(user, { action: "delete", entityType: "board_member", entityId: id, chapterId: m.chapter_id, summary: `Deleted board member ${m.full_name} (${m.position})` }, client);
  });
  return { ok: true };
});
