import type { AgeGroup } from "./constants";

export const UNDER_RANGE_LABEL = "Under 18";
export const UNKNOWN_LABEL = "Age not provided";

export interface AgeBucket {
  label: string;
  count: number;
}

export interface AgeSummary {
  buckets: AgeBucket[];
  /** volunteers with an age inside a configured group */
  eligible: number;
  /** volunteers with no date of birth */
  missing: number;
  /** volunteers whose age is outside every configured group (e.g. under 18) */
  outside: number;
  total: number;
}

export function bucketFor(age: number, groups: AgeGroup[]): string | null {
  for (const g of groups) {
    if (age >= g.min && (g.max === null || age <= g.max)) return g.label;
  }
  return null;
}

/** rows: one row per (age, count); age null = date of birth missing. */
export function summariseAges(rows: { age: number | null; n: number }[], groups: AgeGroup[]): AgeSummary {
  const counts = new Map<string, number>(groups.map((g) => [g.label, 0]));
  let missing = 0;
  let outside = 0;
  let total = 0;
  for (const r of rows) {
    total += r.n;
    if (r.age === null || r.age === undefined) {
      missing += r.n;
      continue;
    }
    const label = bucketFor(r.age, groups);
    if (label) counts.set(label, (counts.get(label) || 0) + r.n);
    else outside += r.n;
  }
  const buckets = groups.map((g) => ({ label: g.label, count: counts.get(g.label) || 0 }));
  const eligible = buckets.reduce((a, b) => a + b.count, 0);
  return { buckets, eligible, missing, outside, total };
}

export function validateAgeGroups(groups: AgeGroup[]): string | null {
  if (!groups.length) return "Add at least one age group.";
  const sorted = [...groups].sort((a, b) => a.min - b.min);
  for (let i = 0; i < sorted.length; i++) {
    const g = sorted[i];
    if (!g.label.trim()) return "Every age group needs a label.";
    if (g.min < 0 || g.min > 120) return `"${g.label}": minimum age must be between 0 and 120.`;
    if (g.max !== null && g.max < g.min) return `"${g.label}": maximum age must be greater than the minimum.`;
    if (g.max === null && i !== sorted.length - 1) return `"${g.label}": only the oldest group can be open-ended.`;
    const next = sorted[i + 1];
    if (next && g.max !== null && next.min <= g.max) return `"${g.label}" overlaps "${next.label}".`;
  }
  return null;
}
