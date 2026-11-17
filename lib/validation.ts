import { z } from "zod";
import {
  ONBOARDING_STATUSES,
  PROGRAM_STATUSES,
  ROLE_LEVELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  VOLUNTEER_STATUSES,
} from "./constants";
import { ROLES } from "./permissions";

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
  chapter_id: reqUuid("Select a main chapter"),
  name: reqText(120),
  city: optText(120),
  description: optText(2000),
  email: optEmail(),
  phone: optText(40),
  established_year: optYear(),
});
export const subChapterPatchSchema = subChapterSchema.partial().extend({ is_active: boolish.optional() });

// ---------- volunteers ----------
export const volunteerSchema = z.object({
  full_name: reqText(150),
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
  chapter_id: reqUuid("Select a main chapter"),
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
  program_ids: z.array(z.string().uuid()).max(50).default([]),
});
export type VolunteerInput = z.infer<typeof volunteerSchema>;

// ---------- board members ----------
export const BOARD_STATUSES = ["active", "former"] as const;
export const boardMemberSchema = z.object({
  chapter_id: reqUuid("Select a main chapter"),
  full_name: reqText(150),
  position: reqText(120),
  email: optEmail(),
  phone_code: volunteerSchema.shape.phone_code,
  phone: volunteerSchema.shape.phone,
  city: optText(120),
  profession: optText(120),
  organization: optText(160),
  linkedin_url: z.preprocess(
    emptyToNull,
    z.string().trim().max(300).url("Enter a full link, e.g. https://linkedin.com/in/…").refine((u) => /^https?:\/\//i.test(u),"Link must start with http:// or https://").nullable().default(null),
  ),
  bio: optText(4000),
  expertise: optText(1000),
  term_start: optDate(),
  term_end: optDate(),
  status: z.enum(BOARD_STATUSES).default("active"),
  sort_order: z.preprocess((v) => (v === "" || v === null || v === undefined ? 100 : Number(v)), z.number().int().min(0).max(10000)),
  notes: optText(4000),
});
// Unknown keys (e.g. an old client still sending "photo") are stripped by zod and never stored.
export const boardMemberPatchSchema = boardMemberSchema.partial();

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
  chapter_id: reqUuid("Select a main chapter"),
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
export const programSchema = z.object({
  name: reqText(150),
  description: optText(4000),
  status: z.enum(PROGRAM_STATUSES).default("active"),
  start_date: optDate(),
  end_date: optDate(),
  coordinator_volunteer_id: optUuid(),
  notes: optText(4000),
});
export const programPatchSchema = programSchema.partial().extend({ is_archived: boolish.optional() });

export const programAssociationSchema = z.object({
  chapter_id: reqUuid("Select a main chapter"),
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
  chapter_id: reqUuid("Select a main chapter"),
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
