import { route, parseJson, forbidden } from "@/lib/api";
import { chapterSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { queryOne } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can create main chapters.");
  const d = await parseJson(req, chapterSchema);
  const row = await queryOne<{ id: string }>(
    `INSERT INTO chapters(name, description, email, phone, website, established_year)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [d.name, d.description, d.email, d.phone, d.website, d.established_year],
  );
  await audit(user, { action: "create", entityType: "chapter", entityId: row!.id, chapterId: row!.id, summary: `Created main chapter ${d.name}` });
  return { id: row!.id };
});
