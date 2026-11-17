import { z } from "zod";
import { route, parseJson, forbidden, ApiError } from "@/lib/api";
import { canManageReference } from "@/lib/permissions";
import { query } from "@/lib/db";
import { audit } from "@/lib/audit";
import { LOGO_MAX_BYTES, sniffImageType } from "@/lib/branding";

const schema = z.object({ data: z.string().min(1).max(Math.ceil(LOGO_MAX_BYTES * 1.4)) });

export const PUT = route(async ({ req, user }) => {
  if (!canManageReference(user)) throw forbidden();
  const { data } = await parseJson(req, schema);
  const bytes = Buffer.from(data.replace(/^data:[^,]*,/, ""), "base64");
  if (bytes.length > LOGO_MAX_BYTES) throw new ApiError(422, "The logo must be 1 MB or smaller.");
  const mime = sniffImageType(bytes);
  if (!mime) throw new ApiError(422, "Upload a PNG, JPG or WebP image.");
  await query(
    `INSERT INTO app_settings(key, value, updated_by, updated_at) VALUES ('logo', $1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [JSON.stringify({ mime, data: bytes.toString("base64") }), user.id],
  );
  await audit(user, { action: "update", entityType: "settings", entityId: "logo", summary: "Uploaded a new logo" });
  return { ok: true };
});

export const DELETE = route(async ({ user }) => {
  if (!canManageReference(user)) throw forbidden();
  await query("DELETE FROM app_settings WHERE key = 'logo'");
  await audit(user, { action: "delete", entityType: "settings", entityId: "logo", summary: "Removed the logo" });
  return { ok: true };
});
