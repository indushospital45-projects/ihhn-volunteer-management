import { routeWithId, parseJson, notFound, ApiError } from "@/lib/api";
import { unitMemberCreateSchema } from "@/lib/validation";
import { queryOne } from "@/lib/db";
import { addUnitMember, listUnitMembers } from "@/lib/data/unit-members";

/** Members of a chapter (table sub_chapters) the user can read. */
export const GET = routeWithId(async ({ user, id }) => ({ items: await listUnitMembers(user, { subChapterId: id }) }));

/** Add a Board / Executive / Non-Executive member to a chapter (existing volunteer or a new person). */
export const POST = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, unitMemberCreateSchema);
  const sub = await queryOne<{ id: string; chapter_id: string; name: string; is_active: boolean }>("SELECT id, chapter_id, name, is_active FROM sub_chapters WHERE id = $1", [id]);
  if (!sub) throw notFound("Chapter");
  if (!sub.is_active) throw new ApiError(409, "This chapter is deactivated. Reactivate it before adding members.");
  return addUnitMember(user, { level: "chapter", id: sub.id, name: sub.name, affiliationId: sub.chapter_id }, d);
});
