// Formatting helpers (client + server).

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = value.length === 10 ? new Date(value + "T00:00:00Z") : new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function ageFromDob(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number);
  if (!y || !m || !d) return null;
  let age = today.getUTCFullYear() - y;
  const mm = today.getUTCMonth() + 1;
  if (mm < m || (mm === m && today.getUTCDate() < d)) age--;
  return age;
}

export function yearsSince(date: string | null | undefined, today = new Date()): number | null {
  const a = ageFromDob(date, today);
  return a === null ? null : Math.max(0, a);
}

export function pct(part: number, total: number): string {
  if (!total) return "0%";
  return `${Math.round((part / total) * 1000) / 10}%`;
}

export function phoneDisplay(code: string | null | undefined, phone: string | null | undefined): string {
  if (!phone) return "—";
  return code ? `${code} ${phone}` : phone;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A same-site path to return to after a form (rejects "//host" and "/\host" open-redirect tricks). */
export function safeReturnTo(value: string | string[] | null | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\") || v.length > 500) return null;
  return v;
}

/** "01 Jan 2027 – 31 Mar 2027", "01 Jan 2027 – ongoing", or "—" without a start date. */
export function formatPeriod(start: string | null | undefined, end: string | null | undefined): string {
  if (!start) return "—";
  return `${formatDate(start)} – ${end ? formatDate(end) : "ongoing"}`;
}
