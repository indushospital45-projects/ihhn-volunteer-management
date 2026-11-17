import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { ageGroupsSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query } from "@/lib/db";
import { audit } from "@/lib/audit";
import { validateAgeGroups } from "@/lib/age";

export const PUT = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden();
  const { groups } = await parseJson(req, ageGroupsSchema);
  const sorted = [...groups].sort((a, b) => a.min - b.min);
  const problem = validateAgeGroups(sorted);
  if (problem) throw new ApiError(422, problem);
  await query(
    `INSERT INTO app_settings(key, value, updated_by, updated_at) VALUES ('age_groups', $1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify(sorted), user.id],
  );
  await audit(user, { action: "update", entityType: "settings", entityId: "age_groups", summary: `Updated age groups: ${sorted.map((g) => g.label).join(", ")}` });
  return { ok: true };
});
