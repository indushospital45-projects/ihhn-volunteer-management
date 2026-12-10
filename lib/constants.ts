// Shared labels and option lists (safe to import from client components).

export const VOLUNTEER_STATUSES = ["active", "inactive", "on_leave"] as const;
export type VolunteerStatus = (typeof VOLUNTEER_STATUSES)[number];
export const VOLUNTEER_STATUS_LABELS: Record<VolunteerStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  on_leave: "On Leave",
};

export const ONBOARDING_STATUSES = ["completed", "in_progress", "not_started"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];
export const ONBOARDING_LABELS: Record<OnboardingStatus, string> = {
  completed: "Completed",
  in_progress: "In Progress",
  not_started: "Not Started",
};

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "completed", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  blocked: "Blocked",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const OPEN_TASK_STATUSES: TaskStatus[] = ["todo", "in_progress", "blocked"];

export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const PROGRAM_STATUSES = ["planned", "active", "paused", "completed"] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];
export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  planned: "Planned",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
};

// ---------- program duration ----------
export const PROGRAM_DURATIONS = [3, 6, 12] as const;
export type ProgramDuration = (typeof PROGRAM_DURATIONS)[number];
export const DEFAULT_PROGRAM_DURATION: ProgramDuration = 12;
/** "3 months" */
export function durationLabel(months: number): string {
  return `${months} month${months === 1 ? "" : "s"}`;
}

/**
 * Last day (YYYY-MM-DD) of a program that starts on `start` (YYYY-MM-DD) and runs `months` months:
 * start + months − 1 day. When the same day does not exist in the target month (31 Jan + 3 months →
 * "31 Apr"), the program ends on the last day of that month (30 Apr). Mirrored in SQL by migration 009.
 */
export function programEndDate(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const idx = y * 12 + (m - 1) + months;
  const ty = Math.floor(idx / 12);
  const tm = idx % 12; // 0-based
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const end = d > lastDay ? new Date(Date.UTC(ty, tm, lastDay)) : new Date(Date.UTC(ty, tm, d - 1));
  return end.toISOString().slice(0, 10);
}

export const ROLE_LEVELS = ["chapter", "sub_chapter", "any"] as const;
export type RoleLevel = (typeof ROLE_LEVELS)[number];
export const ROLE_LEVEL_LABELS: Record<RoleLevel, string> = {
  chapter: "Affiliation",
  sub_chapter: "Chapter",
  any: "Affiliation or Chapter",
};

export interface AgeGroup {
  label: string;
  min: number;
  max: number | null;
}

export const DEFAULT_AGE_GROUPS: AgeGroup[] = [
  { label: "18–24", min: 18, max: 24 },
  { label: "25–34", min: 25, max: 34 },
  { label: "35–44", min: 35, max: 44 },
  { label: "45–54", min: 45, max: 54 },
  { label: "55+", min: 55, max: null },
];

export const CHART_COLORS = ["#3B5EEB", "#14B8A6", "#F59E0B", "#8B5CF6", "#EC4899", "#0EA5E9", "#84CC16", "#F97316", "#64748B", "#1B2A6B"];

// ---------- program plans (one month per month of the program's duration) ----------
export const PLAN_ACTIVITY_STATUSES = ["not_started", "in_progress", "completed", "skipped"] as const;
export type PlanActivityStatus = (typeof PLAN_ACTIVITY_STATUSES)[number];
export const PLAN_ACTIVITY_STATUS_LABELS: Record<PlanActivityStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  skipped: "Skipped",
};
/** Statuses that still need work (used for overdue / due-this-month checks). */
export const OPEN_PLAN_STATUSES: PlanActivityStatus[] = ["not_started", "in_progress"];

export const TAG_KINDS = ["volunteer", "chapter", "sub_chapter"] as const;
export type TagKind = (typeof TAG_KINDS)[number];

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Program Plan (6 months)" */
export function planTitle(months: number): string {
  return `Program Plan (${durationLabel(months)})`;
}

/** First day of the month containing `date` (YYYY-MM-DD → YYYY-MM-01). */
export function monthOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** First day (YYYY-MM-DD) of plan month `n` (1–duration) for a plan starting at `startMonth` (YYYY-MM-01). */
export function planMonthStart(startMonth: string, n: number): string {
  const [y, m] = startMonth.split("-").map(Number);
  const idx = y * 12 + (m - 1) + (n - 1);
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}-01`;
}

/** Last day (YYYY-MM-DD) of the month that starts at `monthStart`. */
export function monthEnd(monthStart: string): string {
  const [y, m] = monthStart.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${monthStart.slice(0, 8)}${String(last).padStart(2, "0")}`;
}

/** "Mar 2027" for a YYYY-MM-DD date. */
export function monthLabel(date: string): string {
  const [y, m] = date.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

// ---------- volunteer profile (form sections "Volunteer interests", "Preferred format") ----------
// "Which area would you like to support?" options live in the support_areas table (Settings → Support areas).

export const HOURS_PER_WEEK = ["1_2", "3_5", "6_10", "10_plus"] as const;
export type HoursPerWeek = (typeof HOURS_PER_WEEK)[number];
export const HOURS_PER_WEEK_LABELS: Record<HoursPerWeek, string> = {
  "1_2": "1–2 Hours",
  "3_5": "3–5 Hours",
  "6_10": "6–10 Hours",
  "10_plus": "10+ Hours",
};

export const VOLUNTEER_FORMATS = ["virtual", "in_person", "hybrid"] as const;
export type VolunteerFormat = (typeof VOLUNTEER_FORMATS)[number];
export const VOLUNTEER_FORMAT_LABELS: Record<VolunteerFormat, string> = {
  virtual: "Virtual",
  in_person: "In Person",
  hybrid: "Hybrid",
};

// ---------- volunteer ratings ----------
/** Volunteers "Rating" filter (on the displayed = most recent rating). */
export const RATING_FILTERS = ["5", "4plus", "3plus", "2minus", "none"] as const;
export type RatingFilter = (typeof RATING_FILTERS)[number];
export const RATING_FILTER_LABELS: Record<RatingFilter, string> = {
  "5": "5 stars",
  "4plus": "4+ stars",
  "3plus": "3+ stars",
  "2minus": "2 stars or less",
  none: "Not rated",
};

/** "4/5", "★★★★☆ 4/5" or "Not rated yet" (exports and plain text). */
export function ratingText(rating: number | null | undefined, stars = false): string {
  if (!rating) return "Not rated yet";
  const n = Math.max(1, Math.min(5, Math.round(rating)));
  return stars ? `${"★".repeat(n)}${"☆".repeat(5 - n)} ${n}/5` : `${n}/5`;
}

/** Label for a stored option value, falling back to the raw value. */
export function optionLabel<T extends string>(labels: Record<T, string>, value: string | null | undefined): string {
  if (!value) return "";
  return (labels as Record<string, string>)[value] ?? value;
}

// ---------- events ----------
export const EVENT_CURRENCIES = ["USD", "CAD", "AUD", "GBP", "EUR", "CHF", "DKK", "NOK", "SEK", "PKR", "AED", "SAR"] as const;
export const DEFAULT_EVENT_CURRENCY = "USD";

/** Suggested sponsor categories (the event form also accepts any other text). */
export const SPONSOR_CATEGORIES = ["Title Sponsor", "Platinum", "Gold", "Silver", "Bronze", "In-kind", "Other"] as const;
export const DEFAULT_SPONSOR_CATEGORY = "Other";
/** In-kind sponsors (goods or services) usually have no amount. */
export const isInKindCategory = (c: string) => c.trim().toLowerCase().replace(/[\s-]/g, "") === "inkind";

/** "USD 1,250.00" */
export function money(amount: number | null | undefined, currency: string): string {
  if (amount === null || amount === undefined) return "—";
  return `${currency} ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Total attended above the venue capacity: allowed only with an explicit override and a reason in the admin notes. */
export function overCapacity(attended: number | null | undefined, capacity: number | null | undefined): boolean {
  return attended !== null && attended !== undefined && capacity !== null && capacity !== undefined && attended > capacity;
}

// ---------- volunteer form: required fields (shared by client and server) ----------
/** Fields the volunteer form requires (with their on-screen labels). Missing ones make a profile "incomplete". */
export const VOLUNTEER_REQUIRED_FIELDS = {
  first_name: "First Name",
  last_name: "Last Name",
  email: "Email",
  phone: "Phone Number",
  country: "Country",
  city: "City",
  profession: "Current Occupation or Area of Study",
  skills: "Skills, Experience, or Areas of Expertise",
  hours_per_week: "Hours available per week",
  volunteer_format: "Preferred volunteer format",
} as const;
export type VolunteerRequiredField = keyof typeof VOLUNTEER_REQUIRED_FIELDS;

/** On-screen label of the Volunteer Categories section (at least one category is required). */
export const VOLUNTEER_CATEGORIES_LABEL = "Volunteer Categories";

/** On-screen label of "Which area would you like to support?" (multiple choice, at least one is required). */
export const SUPPORT_AREAS_LABEL = "Which area would you like to support?";

/**
 * Required fields that are empty, plus:
 * - "category_ids" when the categories are given (an array of ids) but empty;
 * - "support_area_ids" when the support areas are given (an array of ids) but empty;
 * - "support_area_other" when the "Other" option (its id given as `otherAreaId`) is ticked without a description.
 * Mirrored in SQL by PROFILE_INCOMPLETE_SQL.
 */
export function missingVolunteerFields(v: Partial<Record<string, unknown>>, otherAreaId?: string | null): string[] {
  const empty = (x: unknown) => x === null || x === undefined || (typeof x === "string" && x.trim() === "");
  const out: string[] = [];
  for (const k of Object.keys(VOLUNTEER_REQUIRED_FIELDS) as VolunteerRequiredField[]) {
    if (empty(v[k])) out.push(k);
    // the support area question comes right after City on the form
    if (k === "city" && Array.isArray(v.support_area_ids)) {
      if (v.support_area_ids.length === 0) out.push("support_area_ids");
      else if (otherAreaId && v.support_area_ids.includes(otherAreaId) && empty(v.support_area_other)) out.push("support_area_other");
    }
  }
  if (Array.isArray(v.category_ids) && v.category_ids.length === 0) out.unshift("category_ids");
  return out;
}

/** Number of required items on the volunteer form: the fields above, the categories and the support areas. */
export const VOLUNTEER_REQUIRED_TOTAL = Object.keys(VOLUNTEER_REQUIRED_FIELDS).length + 2;

/** Label of an item returned by missingVolunteerFields(). */
export function missingFieldLabel(k: string): string {
  if (k === "category_ids") return `${VOLUNTEER_CATEGORIES_LABEL} (choose at least one)`;
  if (k === "support_area_ids") return `${SUPPORT_AREAS_LABEL} (choose at least one)`;
  if (k === "support_area_other") return "Other support area (description)";
  return (VOLUNTEER_REQUIRED_FIELDS as Record<string, string>)[k] ?? k;
}

// ---------- chapter members (Chapter → Members tab) ----------
export const MEMBER_TYPES = ["board", "executive", "non_executive"] as const;
export type MemberType = (typeof MEMBER_TYPES)[number];
export const MEMBER_TYPE_LABELS: Record<MemberType, string> = {
  board: "Board",
  executive: "Executive",
  non_executive: "Non-Executive",
};
/** Section titles on the Members tab. */
export const MEMBER_TYPE_TITLES: Record<MemberType, string> = {
  board: "Board Members",
  executive: "Executive Members",
  non_executive: "Non-Executive Members",
};
export const MEMBER_STATUSES = ["active", "former"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];
export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = { active: "Active", former: "Former" };
/** Suggestions for the free-text Position / title field. */
export const MEMBER_POSITION_SUGGESTIONS = ["Chair", "Vice Chair", "Secretary", "Treasurer", "Director", "Member"] as const;
/** Members belong to an affiliation (table chapters) or a chapter (table sub_chapters). */
export const MEMBER_LEVELS = ["affiliation", "chapter"] as const;
export type MemberLevel = (typeof MEMBER_LEVELS)[number];
export const MEMBER_LEVEL_LABELS: Record<MemberLevel, string> = { affiliation: "Affiliation", chapter: "Chapter" };
/** Base URL of a unit's pages: /chapters/{id} (affiliation) or /sub-chapters/{id} (chapter). */
export function unitPath(level: MemberLevel, id: string): string {
  return level === "affiliation" ? `/chapters/${id}` : `/sub-chapters/${id}`;
}
