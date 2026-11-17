import { route, parseJson, forbidden, notFound, ApiError } from "@/lib/api";
import { boardMemberSchema } from "@/lib/validation";
import { canManageChapter } from "@/lib/permissions";
import { queryOne, transaction } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(async ({ req, user }) => {
  const d = await parseJson(req, boardMemberSchema);
  const chapter = await queryOne<{ name: string }>("SELECT name FROM chapters WHERE id = $1", [d.chapter_id]);
  if (!chapter) throw notFound("Main chapter");
  if (!canManageChapter(user, d.chapter_id)) throw forbidden("Only the chapter lead or an administrator can manage board members.");
  if (d.term_start && d.term_end && d.term_end < d.term_start) throw new ApiError(422, "Term end cannot be before term start.", { term_end: "Before term start" });
  const id = await transaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO board_members(chapter_id, full_name, position, email, phone_code, phone, city, profession, organization, linkedin_url,
                                 bio, expertise, term_start, term_end, status, sort_order, notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18) RETURNING id`,
      [d.chapter_id, d.full_name, d.position, d.email, d.phone_code, d.phone, d.city, d.profession, d.organization, d.linkedin_url,
        d.bio, d.expertise, d.term_start, d.term_end, d.status, d.sort_order, d.notes, user.id],
    );
    await audit(user, { action: "create", entityType: "board_member", entityId: rows[0].id, chapterId: d.chapter_id, summary: `Added ${d.full_name} (${d.position}) to the board of ${chapter.name}` }, client);
    return rows[0].id;
  });
  return { ok: true, id };
});
