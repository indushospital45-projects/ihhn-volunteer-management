import { route, parseJson, forbidden } from "@/lib/api";
import { supportContactSchema } from "@/lib/validation";
import { canManageReference } from "@/lib/permissions";
import { query } from "@/lib/db";
import { audit, diff } from "@/lib/audit";
import { getSupportContact } from "@/lib/support-contact";

/** "Contact support" on the Help page: administrators only. Stored in app_settings ('support_contact'). */
export const PUT = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden("Only administrators can change the support contact.");
  const d = await parseJson(req, supportContactSchema);
  const { isDefault, ...before } = await getSupportContact();
  await query(
    `INSERT INTO app_settings(key, value, updated_by, updated_at) VALUES ('support_contact', $1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify(d), user.id],
  );
  await audit(user, {
    action: "update",
    entityType: "settings",
    entityId: "support_contact",
    summary: `Updated the Help page support contact (${d.name})`,
    changes: isDefault ? undefined : diff(before as unknown as Record<string, unknown>, d as unknown as Record<string, unknown>),
  });
  return { ok: true };
});
