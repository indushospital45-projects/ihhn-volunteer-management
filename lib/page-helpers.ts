import "server-only";
import { notFound } from "next/navigation";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(id: string) {
  if (!UUID_RE.test(id)) notFound();
}

/** Reads a search param that must be a UUID (ignored otherwise). */
export function uuidParam(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && UUID_RE.test(s) ? s : null;
}

export function strParam(v: string | string[] | undefined, max = 100): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s ? s.slice(0, max) : null;
}

export function dateParam(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

export function enumParam<T extends string>(v: string | string[] | undefined, allowed: readonly T[]): T | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : null;
}

export function qs(base: Record<string, string | null | undefined>, extra: Record<string, string | number | null | undefined> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...extra })) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
