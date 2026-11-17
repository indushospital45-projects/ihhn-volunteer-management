import "server-only";
import { queryOne } from "./db";

export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const LOGO_MAX_BYTES = 1024 * 1024;

export interface StoredLogo {
  mime: (typeof LOGO_TYPES)[number];
  data: string; // base64
}

export async function getLogo(): Promise<(StoredLogo & { updatedAt: string }) | null> {
  const row = await queryOne<{ value: StoredLogo; updated_at: string }>("SELECT value, updated_at FROM app_settings WHERE key = 'logo'");
  return row ? { ...row.value, updatedAt: row.updated_at } : null;
}

/** Public URL of the uploaded logo (cache-busted by its update time), or null when none is set. */
export async function getLogoUrl(): Promise<string | null> {
  const row = await queryOne<{ v: string }>("SELECT extract(epoch FROM updated_at)::bigint::text AS v FROM app_settings WHERE key = 'logo'");
  return row ? `/api/branding/logo?v=${row.v}` : null;
}

/** Detects the real image type from its first bytes, so the declared type cannot lie. */
export function sniffImageType(bytes: Buffer): StoredLogo["mime"] | null {
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
