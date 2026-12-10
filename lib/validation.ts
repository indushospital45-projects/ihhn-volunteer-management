import { z } from "zod";
import {
  EVENT_CURRENCIES,
  DEFAULT_SPONSOR_CATEGORY,
  isInKindCategory,
  HOURS_PER_WEEK,
  ONBOARDING_STATUSES,
  VOLUNTEER_FORMATS,
  PLAN_ACTIVITY_STATUSES,
  DEFAULT_PROGRAM_DURATION,
  PROGRAM_DURATIONS,
  PROGRAM_STATUSES,
  TAG_KINDS,
  ROLE_LEVELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  VOLUNTEER_STATUSES,
  MEMBER_STATUSES,
  MEMBER_TYPES,
} from "./constants";
import { ROLES } from "./permissions";
import { CATEGORY_COLOUR_KEYS, CATEGORY_ICON_KEYS } from "./category-style";
import { missingVolunteerFields } from "./constants";
export { missingVolunteerFields, VOLUNTEER_REQUIRED_FIELDS, type VolunteerRequiredField } from "./constants";

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export const reqText = (max = 200) => z.string({ required_error: "Required" }).trim().min(1, "Required").max(max);
export const optText = (max = 2000) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable().default(null));
export const optUuid = () => z.preprocess(emptyToNull, z.string().uuid("Invalid selection").nullable().default(null));
export const reqUuid = (msg = "Required") => z.string({ required_error: msg }).uuid(msg);

function isRealDate(s: string): boolean {
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export const optDate = () =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
      .refine(isRealDate, "Not a valid date")
      .nullable()
      .default(null),
  );
export const optEmail = () =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? null : v.trim().toLowerCase()) : v),
    z.string().email("Invalid email address").max(254).nullable().default(null),
  );
export const optYear = () =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int("Must be a whole year").min(1900).max(2100).nullable().default(null),
  );
/** An https:// link (e.g. a WhatsApp group invite). */
export const optHttpsUrl = (example = "https://chat.whatsapp.com/…") =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(500)
      .url(`Enter a full link, e.g. ${example}`)
      .refine((u) => /^https:\/\/\S+$/i.test(u), "The link must start with https://")
      .nullable()
      .default(null),
  );
const optEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(emptyToNull, z.enum(values, { errorMap: () => ({ message: "Choose one of the options" }) }).nullable().default(null));
const boolish = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

// ---------- organisation ----------
export const chapterSchema = z.object({
  name: reqText(120),
  description: optText(2000),
  email: optEmail(),
  phone: optText(40),
  website: optText(200),
  established_year: optYear(),
});
export const chapterPatchSchema = chapterSchema.partial().extend({ is_active: boolish.optional() });

export const subChapterSchema = z.object({
  chapter_id: reqUuid("Select an affiliation"),
  name: reqText(120),
  country: optText(80),
  city: optText(120),
  region: optText(120),
  whatsapp_group_link: optHttpsUrl(),
  description: optText(2000),
  email: optEmail(),
  phone: optText(40),
  established_year: optYear(),
});
export const subChapterPatchSchema = subChapterSchema.partial().extend({ is_active: boolish.optional() });

// ---------- volunteers ----------
/**
 * Volunteer fields. New fields are optional here so existing (older) volunteers keep working;
 * volunteerCreateSchema makes the form's required fields required for new volunteers.
 */
export const volunteerSchema = z.object({
  first_name: optText(80),
  last_name: optText(80),
  /** derived from first + last name; still accepted on its own (imports with a "Full name" column) */
  full_name: optText(150),
  country: optText(80),
  province: optText(80),
  // "Which area would you like to support?" is multiple choice: support_area_ids (create / patch schemas below),
  // saved in volunteer_support_area_links and checked by resolveSupportAreas().
  /** description when the "Other" option is ticked */
  support_area_other: optText(200),
  hours_per_week: optEnum(HOURS_PER_WEEK),
  volunteer_format: optEnum(VOLUNTEER_FORMATS),
  email: optEmail(),
  phone_code: z.preprocess(
    (v) => {
      if (typeof v !== "string") return v;
      const t = v.trim().replace(/\s/g, "");
      if (!t) return null;
      return t.startsWith("+") ? t : `+${t}`;
    },
    z.string().regex(/^\+[0-9]{1,4}$/, "Dialing code like +1 or +92").nullable().default(null),
  ),
  phone: z.preprocess(
    emptyToNull,
    z.string().trim().regex(/^[0-9()\-\s.]{4,25}$/, "Digits only (spaces and dashes allowed)").nullable().default(null),
  ),
  chapter_id: reqUuid("Select an affiliation"),
  sub_chapter_id: optUuid(),
  city: optText(120),
  designation: optText(120),
  profession: optText(120),
  date_of_birth: optDate(),
  start_date: optDate(),
  status: z.enum(VOLUNTEER_STATUSES).default("active"),
  onboarding_status: z.enum(ONBOARDING_STATUSES).default("not_started"),
  skills: optText(1000),
  current_responsibilities: optText(2000),
  notes: optText(4000),
  // Programs are no longer chosen on the volunteer form: they come from program tagging (Program pages).
});
export type VolunteerInput = z.infer<typeof volunteerSchema>;

/** The volunteer's name: either first name (+ last name) or, for imports, a full name. */
export function volunteerFullName(v: { first_name?: string | null; last_name?: string | null; full_name?: string | null }): string {
  const joined = [v.first_name, v.last_name].filter((x) => x && x.trim()).map((x) => x!.trim()).join(" ");
  return joined || (v.full_name ?? "").trim();
}

/** One event a volunteer helped at ("Events volunteered at"), with an optional role such as "Ticket desk". */
export const eventTagSchema = z.object({
  event_id: z.string().uuid("Invalid event"),
  role_at_event: optText(80),
});
/**
 * The volunteer's events. Duplicates are merged (the last role given wins); existence and scope of every event
 * are checked by syncVolunteerEvents().
 */
export const eventTagsSchema = z
  .array(eventTagSchema)
  .max(500, "At most 500 events")
  .transform((a) => Array.from(new Map(a.map((t) => [t.event_id, t])).values()));
export type EventTagInput = z.infer<typeof eventTagSchema>;

/** "Add volunteers" on an event page: several volunteers at once, each with an optional role at the event. */
export const eventVolunteersAddSchema = z.object({
  volunteers: z
    .array(z.object({ volunteer_id: z.string().uuid("Invalid selection"), role_at_event: optText(80) }))
    .min(1, "Select at least one volunteer")
    .max(300, "At most 300 volunteers at a time")
    .transform((a) => Array.from(new Map(a.map((t) => [t.volunteer_id, t])).values())),
});

/**
 * Volunteer Categories: ids of the chosen categories (duplicates removed). Existence, and that a deactivated
 * category cannot be newly chosen, are checked by syncVolunteerCategories().
 */
export const categoryIdsSchema = z
  .array(z.string().uuid("Invalid category"), { invalid_type_error: "Choose at least one category" })
  .max(50, "At most 50 categories")
  .transform((a) => Array.from(new Set(a)));
const CATEGORY_REQUIRED = "Choose at least one category";

/**
 * "Which area would you like to support?": ids of the ticked options (duplicates removed). Existence, deactivated
 * options and the "Other" description are checked by resolveSupportAreas().
 */
export const supportAreaIdsSchema = z
  .array(z.string().uuid("Invalid support area"), { invalid_type_error: "Choose at least one area" })
  .max(50, "At most 50 areas")
  .transform((a) => Array.from(new Set(a)));
const SUPPORT_AREA_REQUIRED = "Choose at least one area";

/** A star rating of a volunteer: 1–5 whole stars, an optional comment and an optional event it is for. */
export const volunteerRatingSchema = z.object({
  rating: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
    z
      .number({ required_error: "Choose 1 to 5 stars", invalid_type_error: "Choose 1 to 5 stars" })
      .int("Choose whole stars")
      .min(1, "Choose 1 to 5 stars")
      .max(5, "Choose 1 to 5 stars"),
  ),
  comment: optText(1000),
  event_id: optUuid(),
});
export type VolunteerRatingInput = z.infer<typeof volunteerRatingSchema>;

/** Optional rating saved together with the Add / Edit volunteer form: null or missing = no rating. */
const optionalRatingSchema = z.preprocess((v) => (v === "" || v === undefined ? null : v), volunteerRatingSchema.nullable()).optional();

/** New volunteers from the form: every field marked * is required ("Other" needs a description: checked by the API). */
export const volunteerCreateSchema = volunteerSchema
  .extend({
    confirm_not_duplicate: z.boolean().optional(),
    events: eventTagsSchema.optional(),
    category_ids: categoryIdsSchema.default([]),
    support_area_ids: supportAreaIdsSchema.default([]),
    rating: optionalRatingSchema,
  })
  .superRefine((d, ctx) => {
    for (const k of missingVolunteerFields(d)) {
      const message =
        k === "support_area_other" ? "Please describe the area" : k === "category_ids" ? CATEGORY_REQUIRED : k === "support_area_ids" ? SUPPORT_AREA_REQUIRED : "Required";
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [k], message });
    }
  });

/**
 * Edits: the same fields, all optional (older volunteers may still be incomplete). Categories, when sent, cannot
 * be emptied: volunteers without categories are asked to choose at least one on their next edit.
 */
export const volunteerPatchSchema = volunteerSchema
  .partial()
  .extend({ events: eventTagsSchema.optional(), category_ids: categoryIdsSchema.optional(), support_area_ids: supportAreaIdsSchema.optional(), rating: optionalRatingSchema })
  .superRefine((d, ctx) => {
  if (d.category_ids && d.category_ids.length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["category_ids"], message: CATEGORY_REQUIRED });
  if (d.support_area_ids && d.support_area_ids.length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["support_area_ids"], message: SUPPORT_AREA_REQUIRED });
  if (d.first_name === null && (d.full_name === undefined || d.full_name === null)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["first_name"], message: "Required" });
  }
});

/** Imports: a name (full name, or first name) and an affiliation are required; other fields may be empty. */
export const volunteerImportSchema = volunteerSchema.superRefine((d, ctx) => {
  if (!volunteerFullName(d)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["full_name"], message: "Required (full name, or first name)" });
});

// ---------- events ----------
const optMoney = () =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : v),
    z
      .number({ invalid_type_error: "Enter an amount" })
      .min(0, "Cannot be negative")
      .max(9999999999.99, "Amount is too large")
      .transform((n) => Math.round(n * 100) / 100)
      .nullable()
      .default(null),
  );
const optCount = () =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number({ invalid_type_error: "Enter a whole number" }).int("Enter a whole number").min(0, "Cannot be negative").max(10_000_000).nullable().default(null),
  );
/** One ticket category (General, VIP, Family Table …). Its total (price × sold) is always calculated. */
export const ticketCategorySchema = z
  .object({
    id: optUuid(),
    name: reqText(80),
    price: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? undefined : typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : v),
      z
        .number({ required_error: "Enter a price", invalid_type_error: "Enter a price" })
        .min(0, "Cannot be negative")
        .max(9999999999.99, "Price is too large")
        .transform((n) => Math.round(n * 100) / 100),
    ),
    quantity_available: optCount(),
    quantity_sold: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? 0 : Number(v)),
      z.number({ invalid_type_error: "Enter a whole number" }).int("Enter a whole number").min(0, "Cannot be negative").max(10_000_000),
    ),
  })
  .superRefine((c, ctx) => {
    if (c.quantity_available !== null && c.quantity_sold > c.quantity_available) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["quantity_sold"], message: "More than available" });
    }
  });
export type TicketCategoryInput = z.infer<typeof ticketCategorySchema>;
export const ticketCategoriesSchema = z
  .array(ticketCategorySchema, { required_error: "Add at least one ticket category" })
  .min(1, "Add at least one ticket category")
  .max(30, "At most 30 ticket categories")
  .superRefine((cats, ctx) => {
    const seen = new Map<string, number>();
    cats.forEach((c, i) => {
      const key = c.name.trim().toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "name"], message: "Name used twice" });
      else seen.set(key, i);
    });
  });

/**
 * One sponsor of an event ("Sponsors" table): category (a suggestion such as Gold, or any text), name and amount in
 * the event's currency. The amount is required, except for In-kind sponsors and for rows saved earlier without one
 * (sponsors moved from the old text field by migration 026), which may stay empty.
 */
export const eventSponsorSchema = z.object({
  /** id of an existing row, so it is updated in place */
  id: optUuid(),
  category: z.preprocess((v) => (typeof v === "string" && v.trim() ? v : DEFAULT_SPONSOR_CATEGORY), z.string().trim().max(60, "At most 60 characters")),
  sponsor_name: z.string({ required_error: "Enter the sponsor's name" }).trim().min(1, "Enter the sponsor's name").max(200, "At most 200 characters"),
  amount: optMoney(),
  notes: optText(500),
});
export type EventSponsorInput = z.infer<typeof eventSponsorSchema>;
export const eventSponsorsSchema = z
  .array(eventSponsorSchema)
  .max(200, "At most 200 sponsors")
  .superRefine((rows, ctx) => {
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      const key = r.sponsor_name.trim().toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "sponsor_name"], message: "Sponsor listed twice" });
      seen.add(key);
      if (r.amount === null && !r.id && !isInKindCategory(r.category)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "amount"], message: "Enter an amount (optional for In-kind)" });
      }
    });
  });

export const eventSchema = z.object({
  sub_chapter_id: reqUuid("Select a chapter"),
  event_name: reqText(200),
  event_date: optDate(),
  venue: optText(300),
  currency: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().toUpperCase() : "USD"), z.enum(EVENT_CURRENCIES, { errorMap: () => ({ message: "Choose a currency" }) })),
  /** replaces the single ticket price; "Amount Received from Tickets" = sum of price × sold */
  ticket_categories: ticketCategoriesSchema,
  celebrity_guests: optText(2000),
  venue_capacity: optCount(),
  total_attended: optCount(),
  amount_pledged: optMoney(),
  funds_collected: optMoney(),
  funds_collected_as_of: optDate(),
  /** sponsor rows (event_sponsors); "Total sponsorship" = sum of the amounts */
  sponsors: eventSponsorsSchema.default([]),
  admin_notes: optText(8000),
  /** confirms saving an attendance above the venue capacity (a reason must be given in admin notes) */
  confirm_over_capacity: z.boolean().optional(),
});
export type EventInput = z.infer<typeof eventSchema>;
export const eventPatchSchema = eventSchema.partial();

// ---------- leadership ----------
export const leadershipRoleSchema = z.object({
  name: reqText(80),
  level: z.enum(ROLE_LEVELS),
  max_active_per_unit: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(100).nullable().default(null),
  ),
  sort_order: z.preprocess((v) => (v === "" || v === undefined ? 0 : Number(v)), z.number().int().default(0)),
});
export const leadershipRolePatchSchema = leadershipRoleSchema.partial().extend({ is_active: boolish.optional() });

export const leadershipSchema = z.object({
  volunteer_id: reqUuid("Select a volunteer"),
  role_id: reqUuid("Select a role"),
  chapter_id: reqUuid("Select an affiliation"),
  sub_chapter_id: optUuid(),
  start_date: optDate(),
  notes: optText(1000),
});
export const leadershipPatchSchema = z.object({
  action: z.enum(["end", "edit"]),
  end_date: optDate(),
  start_date: optDate(),
  notes: optText(1000),
});

// ---------- programs ----------
/**
 * One assignment of a volunteer to a work area of a program ("Team & work areas"), optionally as the area's lead.
 * A volunteer may be in several work areas of the same program.
 */
export const programAssignmentSchema = z.object({
  work_area_id: z.string().uuid("Invalid work area"),
  volunteer_id: z.string().uuid("Invalid selection"),
  is_area_lead: z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v ?? false), z.boolean()),
  notes: optText(300),
});
export type ProgramAssignmentInput = z.infer<typeof programAssignmentSchema>;
export const programAssignmentsSchema = z
  .array(programAssignmentSchema)
  .max(3000, "At most 3000 assignments")
  .default([])
  .superRefine((a, ctx) => {
    const seen = new Set<string>();
    const leads = new Set<string>();
    a.forEach((x, i) => {
      const key = `${x.work_area_id}:${x.volunteer_id}`;
      if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i], message: "A volunteer is selected twice in the same work area" });
      seen.add(key);
      if (x.is_area_lead) {
        if (leads.has(x.work_area_id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "is_area_lead"], message: "Only one area lead per work area" });
        leads.add(x.work_area_id);
      }
    });
  });
/** "Team & work areas" only (team page: leads and administrators). */
export const programTeamBodySchema = z.object({ assignments: programAssignmentsSchema });

export const programSchema = z.object({
  name: reqText(150),
  status: z.enum(PROGRAM_STATUSES).default("active"),
  start_date: optDate(),
  /** 3, 6 or 12 months. The end date is always calculated on the server from start date + duration. */
  duration_months: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? DEFAULT_PROGRAM_DURATION : Number(v)),
    z.number({ invalid_type_error: "Choose a duration" }).refine((n) => (PROGRAM_DURATIONS as readonly number[]).includes(n), "Choose 3, 6 or 12 months"),
  ),
  /** internal – hidden from viewers (combines the former Description and Notes) */
  admin_notes: optText(8000),
  work_area_ids: z.array(z.string().uuid()).max(50).default([]),
  /** "Team & work areas": volunteers per selected work area */
  assignments: programAssignmentsSchema,
});
export const programPatchSchema = programSchema.partial().extend({
  is_archived: boolish.optional(),
  assignments: programAssignmentsSchema.optional(),
  /** confirms deleting the plan activities that fall outside a shortened duration */
  remove_out_of_range_activities: boolish.optional(),
});

// ---------- affiliation & chapter members (Board / Executive / Non-Executive; table unit_members) ----------
const memberFields = z.object({
  member_type: z.enum(MEMBER_TYPES, { errorMap: () => ({ message: "Choose Board, Executive or Non-Executive" }) }),
  position: optText(120),
  start_date: optDate(),
  end_date: optDate(),
  status: z.enum(MEMBER_STATUSES, { errorMap: () => ({ message: "Choose Active or Former" }) }).default("active"),
  notes: optText(2000),
});
const endAfterStart = (d: { start_date?: string | null; end_date?: string | null }, ctx: z.RefinementCtx) => {
  if (d.start_date && d.end_date && d.end_date < d.start_date) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["end_date"], message: "Cannot be before the start date" });
  }
};
/** "Add new person" on the Members tab: creates a volunteer with the minimum fields, then adds them. */
export const newMemberPersonSchema = z
  .object({ first_name: reqText(80), last_name: reqText(80) })
  .merge(volunteerSchema.pick({ email: true, phone_code: true, phone: true }))
  .superRefine((d, ctx) => {
    if (!d.email) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["email"], message: "Required" });
    if (!d.phone) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: "Required" });
  });
/** Add a member: an existing volunteer (volunteer_id) or a new person (new_person), not both. */
export const unitMemberCreateSchema = memberFields
  .extend({ volunteer_id: optUuid(), new_person: newMemberPersonSchema.optional() })
  .superRefine((d, ctx) => {
    endAfterStart(d, ctx);
    if (!d.volunteer_id && !d.new_person) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["volunteer_id"], message: "Choose a volunteer or add a new person" });
    if (d.volunteer_id && d.new_person) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["volunteer_id"], message: "Choose either an existing volunteer or a new person" });
  });
export type UnitMemberCreateInput = z.infer<typeof unitMemberCreateSchema>;
/** Edit a member (the person cannot change), or end the membership with { end: true }. */
export const unitMemberPatchSchema = memberFields
  .partial()
  .extend({ end: z.literal(true).optional() })
  .superRefine(endAfterStart);

// ---------- support areas ("Which area would you like to support?" options) ----------
export const supportAreaSchema = z.object({
  name: reqText(120),
  sort_order: z.preprocess((v) => (v === "" || v === undefined || v === null ? 100 : Number(v)), z.number().int().min(0).max(10000)),
});
export const supportAreaPatchSchema = supportAreaSchema.partial().extend({
  is_active: boolish.optional(),
  /** move one position up or down in the list */
  move: z.enum(["up", "down"]).optional(),
});

// ---------- volunteer categories (Settings → Volunteer categories) ----------
const categoryIcon = z.enum(CATEGORY_ICON_KEYS as [string, ...string[]], { errorMap: () => ({ message: "Choose an icon" }) });
const categoryColour = z.enum(CATEGORY_COLOUR_KEYS as [string, ...string[]], { errorMap: () => ({ message: "Choose a colour" }) });
const sortOrder = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? 100 : Number(v)),
  z.number({ invalid_type_error: "Enter a whole number" }).int("Enter a whole number").min(0).max(10000),
);
export const volunteerCategorySchema = z.object({
  name: reqText(120),
  description: optText(300),
  icon: categoryIcon.default("tag"),
  colour: categoryColour.default("slate"),
  sort_order: sortOrder,
});
export const volunteerCategoryPatchSchema = z.object({
  name: reqText(120).optional(),
  description: optText(300).optional(),
  icon: categoryIcon.optional(),
  colour: categoryColour.optional(),
  sort_order: sortOrder.optional(),
  is_active: boolish.optional(),
  /** move one position up or down in the list */
  move: z.enum(["up", "down"]).optional(),
});

// ---------- work areas ----------
export const workAreaSchema = z.object({
  name: reqText(80),
  sort_order: z.preprocess((v) => (v === "" || v === undefined || v === null ? 100 : Number(v)), z.number().int().min(0).max(10000)),
});
export const workAreaPatchSchema = workAreaSchema.partial().extend({
  is_active: boolish.optional(),
  /** move one position up or down in the list */
  move: z.enum(["up", "down"]).optional(),
});

// ---------- program plans ----------
const monthStart = z
  .string({ required_error: "Required" })
  .regex(/^\d{4}-\d{2}(-01)?$/, "Choose a month")
  .transform((s) => (s.length === 7 ? `${s}-01` : s))
  .refine((s) => isRealDate(s), "Not a valid month");
export const programPlanSchema = z.object({
  start_month: monthStart,
  notes: optText(4000),
});

const percent = z.preprocess((v) => (v === "" || v === undefined || v === null ? 0 : Number(v)), z.number().int("Whole number").min(0, "0–100").max(100, "0–100"));

/** One tag: a volunteer, a whole chapter or a whole sub-chapter, with the work areas they handle. */
export const planTagSchema = z.object({
  kind: z.enum(TAG_KINDS),
  id: z.string().uuid(),
  work_area_ids: z.array(z.string().uuid()).max(20).default([]),
});
export const planTagsSchema = z.array(planTagSchema).max(300).default([]);

export const planActivitySchema = z.object({
  month_no: z.preprocess((v) => Number(v), z.number({ invalid_type_error: "Choose a month" }).int().min(1, "Choose a month").max(12, "Choose a month")), // further limited to the program's duration by the API
  title: reqText(200),
  description: optText(4000),
  work_area_id: optUuid(),
  target: optText(300),
  due_date: optDate(),
  status: z.enum(PLAN_ACTIVITY_STATUSES).default("not_started"),
  progress: percent,
  notes: optText(4000),
  tags: planTagsSchema,
});
export const planActivityPatchSchema = planActivitySchema.partial().extend({ tags: planTagsSchema.optional() });

export const programAssociationSchema = z.object({
  chapter_id: reqUuid("Select an affiliation"),
  sub_chapter_id: optUuid(),
  start_date: optDate(),
  notes: optText(1000),
});
export const programAssociationPatchSchema = z.object({
  is_active: boolish,
  end_date: optDate(),
});
/** Correct a link's dates and notes without ending or re-activating it. */
export const programAssociationEditSchema = z.object({
  action: z.literal("edit"),
  start_date: optDate(),
  end_date: optDate(),
  notes: optText(1000),
});

// ---------- tasks ----------
export const taskSchema = z.object({
  title: reqText(200),
  description: optText(5000),
  chapter_id: reqUuid("Select an affiliation"),
  sub_chapter_id: optUuid(),
  program_id: optUuid(),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  status: z.enum(TASK_STATUSES).default("todo"),
  start_date: optDate(),
  due_date: optDate(),
  assignee_ids: z.array(z.string().uuid()).max(50).default([]),
});
export const taskPatchSchema = taskSchema.partial().extend({
  progress: z.preprocess((v) => (v === "" || v === undefined ? undefined : Number(v)), z.number().int().min(0).max(100).optional()),
});
export const taskUpdateSchema = z.object({
  body: reqText(4000),
});

// ---------- users ----------
export const userCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  name: reqText(120),
  role: z.enum(ROLES),
  chapter_ids: z.array(z.string().uuid()).default([]),
  sub_chapter_ids: z.array(z.string().uuid()).default([]),
});
export const userPatchSchema = z.object({
  name: reqText(120).optional(),
  role: z.enum(ROLES).optional(),
  is_active: boolish.optional(),
  chapter_ids: z.array(z.string().uuid()).optional(),
  sub_chapter_ids: z.array(z.string().uuid()).optional(),
  reset_password: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Required"),
  new_password: z.string().min(1, "Required"),
});

/** "Contact support" box on the Help page (Settings → Help & support). */
export const supportContactSchema = z.object({
  name: reqText(120),
  email: optEmail(),
  phone: optText(40),
  hours: optText(120),
  note: optText(500),
});

export const ageGroupsSchema = z.object({
  groups: z
    .array(
      z.object({
        label: reqText(30),
        min: z.coerce.number().int().min(0).max(120),
        max: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(0).max(150).nullable()),
      }),
    )
    .min(1)
    .max(12),
});
