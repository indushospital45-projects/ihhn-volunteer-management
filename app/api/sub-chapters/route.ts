import { route, parseJson, forbidden, notFound } from "@/lib/api";
import { subChapterSchema } from "@/lib/validation";
import { canManageChapter } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(async ({ req, user }) => {
  const d = await parseJson(req, subChapterSchema);
  const chapter = await queryOne<{ is_active: boolean }>("SELECT is_active FROM chapters WHERE id = $1", [d.chapter_id]);
  if (!chapter) throw notFound("Main chapter");
  if (!canManageChapter(user, d.chapter_id)) throw forbidden("You can only add sub-chapters to your own main chapter.");
  const row = await queryOne<{ id: string }>(
    `INSERT INTO sub_chapters(chapter_id, name, city, description, email, phone, established_year)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [d.chapter_id, d.name, d.city, d.description, d.email, d.phone, d.established_year],
  );
  await audit(user, { action: "create", entityType: "sub_chapter", entityId: row!.id, chapterId: d.chapter_id, subChapterId: row!.id, summary: `Created sub-chapter ${d.name}` });
  return { id: row!.id };
});
