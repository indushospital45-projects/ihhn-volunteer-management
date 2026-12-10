import "server-only";
import { queryOne } from "./db";

/** "Contact support" box on the Help page. Administrators change it in Settings → Help & support. */
export interface SupportContact {
  name: string;
  email: string | null;
  phone: string | null;
  /** e.g. "Monday–Friday, 9am–5pm (US Central)" */
  hours: string | null;
  note: string | null;
}

/** Shown until an administrator fills in the real contact (a clear placeholder, not a real address). */
export const DEFAULT_SUPPORT_CONTACT: SupportContact = {
  name: "[Support name]",
  email: "[support email]",
  phone: null,
  hours: null,
  note: "An administrator can change these details in Settings → Help & support.",
};

export async function getSupportContact(): Promise<SupportContact & { isDefault: boolean }> {
  const row = await queryOne<{ value: Partial<SupportContact> }>("SELECT value FROM app_settings WHERE key = 'support_contact'");
  if (!row) return { ...DEFAULT_SUPPORT_CONTACT, isDefault: true };
  return {
    name: row.value.name || DEFAULT_SUPPORT_CONTACT.name,
    email: row.value.email ?? null,
    phone: row.value.phone ?? null,
    hours: row.value.hours ?? null,
    note: row.value.note ?? null,
    isDefault: false,
  };
}
