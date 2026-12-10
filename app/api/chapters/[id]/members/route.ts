import { routeWithId, parseJson, notFound, ApiError } from "@/lib/api";
import { unitMemberCreateSchema } from "@/lib/validation";
import { queryOne } from "@/lib/db";
import { addUnitMember, listUnitMembers } from "@/lib/data/unit-members";

/** Affiliation-level members of an affiliation (table chapters) the user can read. */
export const GET = routeWithId(async ({ user, id }) => ({ items: await listUnitMembers(user, { affiliationId: id }) }));

/** Add a Board / Executive / Non-Executive member to an affiliation (administrators and its Affiliation Lead). */
export const POST = routeWithId(async ({ req, user, id }) => {
  const d = await parseJson(req, unitMemberCreateSchema);
  const aff = await queryOne<{ id: string; name: string; is_active: boolean }>("SELECT id, name, is_active FROM chapters WHERE id = $1", [id]);
  if (!aff) throw notFound("Affiliation");
  if (!aff.is_active) throw new ApiError(409, "This affiliation is deactivated. Reactivate it before adding members.");
  return addUnitMember(user, { level: "affiliation", id: aff.id, name: aff.name, affiliationId: aff.id }, d);
});
