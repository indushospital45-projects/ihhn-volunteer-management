"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  Clock,
  LayoutGrid,
  MapPin,
  MonitorSmartphone,
  Save,
  Sparkles,
  Star,
  User,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button, Field, FormError, Input, RadioGroup, Select, Textarea } from "@/components/client/form";
import { useToast } from "@/components/client/toast";
import { useForm } from "@/components/client/use-form";
import { api } from "@/components/client/api";
import { ActionButton } from "@/components/client/action-button";
import {
  HOURS_PER_WEEK,
  HOURS_PER_WEEK_LABELS,
  ONBOARDING_LABELS,
  ONBOARDING_STATUSES,
  VOLUNTEER_CATEGORIES_LABEL,
  VOLUNTEER_FORMATS,
  VOLUNTEER_FORMAT_LABELS,
  VOLUNTEER_STATUSES,
  VOLUNTEER_STATUS_LABELS,
  missingFieldLabel,
  missingVolunteerFields,
  optionLabel,
  SUPPORT_AREAS_LABEL,
  VOLUNTEER_REQUIRED_TOTAL,
} from "@/lib/constants";
import { Avatar } from "@/components/ui";
import { CategoryChip } from "@/components/category-chips";
import { UnitFields, type UnitOptionsProps } from "./unit-fields";
import { RoleTagSelect, type RoleTagValue } from "./role-tag-select";
import { CategoryPicker, type CategoryOption } from "./category-picker";
import { SupportAreaPicker, type SupportAreaOption } from "./support-area-picker";
import { StarPicker } from "@/components/client/star-picker";
import { InfoTip } from "@/components/client/info-tip";
import { RatingAverage, RatingStars } from "@/components/rating";

export type { SupportAreaOption };

/** Explains the Rating card (also used on the profile). */
export const RATING_INFO =
  "An internal 1–5 star score for how well the volunteer helped. Each rating is kept in the history; the newest one is shown on the profile. Viewers cannot see ratings.";

/** An event the volunteer can be tagged on: "Annual Gala – 12 Mar 2026 – Houston". */
export interface VolunteerEventOption {
  id: string;
  label: string;
  /** affiliation, shown under the label */
  detail?: string;
  /** extra search words, e.g. the ISO date */
  search?: string;
}

/** A current tag ("Events volunteered at") on an event the user can see. */
export interface VolunteerEventTag {
  event_id: string;
  role_at_event: string | null;
  label: string;
}

export interface VolunteerInitial {
  id?: string;
  volunteer_code?: string | null;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  email: string | null;
  phone_code: string | null;
  phone: string | null;
  country?: string | null;
  province?: string | null;
  /** "Which area would you like to support?" (ids, one or more) */
  support_area_ids?: string[];
  support_area_other?: string | null;
  hours_per_week?: string | null;
  volunteer_format?: string | null;
  /** Volunteer Categories (ids) */
  category_ids?: string[];
  chapter_id: string;
  sub_chapter_id: string | null;
  city: string | null;
  designation: string | null;
  profession: string | null;
  date_of_birth: string | null;
  start_date: string | null;
  status: string;
  onboarding_status: string;
  skills: string | null;
  current_responsibilities: string | null;
  notes: string | null;
}

interface Dup {
  id: string;
  volunteer_code: string;
  full_name: string;
  chapter_name: string;
  reason: string;
}

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) => values.map((v) => ({ value: v, label: labels[v] }));

/** A form section: a card with a dark header bar (icon + title). */
function Section({
  id,
  icon: Icon,
  title,
  required,
  children,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  /** shows a red * after the title (the whole section is required) */
  required?: boolean;
  children: React.ReactNode;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex items-center gap-2.5 bg-brand-900 px-5 py-3 text-white">
        <Icon className="h-5 w-5 shrink-0 text-white/90" aria-hidden />
        <h2 id={headingId} className="font-display text-[15px] font-semibold tracking-tight">
          {title}
          {required && <span className="ml-0.5 text-red-300" aria-hidden>*</span>}
        </h2>
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

/** One line of the Quick Summary card. */
function SummaryRow({ icon: Icon, label, value, muted }: { icon: LucideIcon; label: string; value: React.ReactNode; muted?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
      <dt className="min-w-0 flex-1 text-sm text-slate-600">{label}</dt>
      <dd className={clsx("max-w-[55%] text-right text-sm font-semibold", muted ? "font-normal text-slate-400" : "text-slate-900")}>{value}</dd>
    </div>
  );
}

const splitSkills = (s: string) => s.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);

export function VolunteerForm({
  initial,
  units,
  supportAreas,
  categoryOptions,
  showDob,
  requireSub,
  eventOptions,
  initialEvents = [],
  hiddenEvents = 0,
  rating,
  breadcrumbs,
}: {
  initial?: VolunteerInitial;
  units: UnitOptionsProps;
  /** active options, plus the volunteer's current ones that have been deactivated since */
  supportAreas: SupportAreaOption[];
  /** active volunteer categories, plus the volunteer's current ones that have been deactivated since */
  categoryOptions: CategoryOption[];
  showDob: boolean;
  requireSub?: boolean;
  /** events in the user's scope, newest first */
  eventOptions: VolunteerEventOption[];
  /** the volunteer's current tags on events the user can see */
  initialEvents?: VolunteerEventTag[];
  /** tags on events outside the user's scope (kept unchanged) */
  hiddenEvents?: number;
  /**
   * Rating card (optional new rating, saved with the volunteer). Given only when the user may rate volunteers
   * here: administrators, Affiliation Leads and Chapter Leads in their scope, never Viewers (checked on the server too).
   */
  rating?: { current: number | null; average: number | null; count: number };
  breadcrumbs?: { label: string; href?: string }[];
}) {
  const edit = !!initial?.id;
  const router = useRouter();
  const toast = useToast();
  const f = useForm({
    first_name: initial?.first_name ?? (edit && !initial?.last_name ? initial?.full_name ?? "" : ""),
    last_name: initial?.last_name ?? "",
    email: initial?.email ?? "",
    phone_code: initial?.phone_code ?? "",
    phone: initial?.phone ?? "",
    country: initial?.country ?? "",
    city: initial?.city ?? "",
    province: initial?.province ?? "",
    support_area_other: initial?.support_area_other ?? "",
    profession: initial?.profession ?? "",
    skills: initial?.skills ?? "",
    hours_per_week: initial?.hours_per_week ?? "",
    volunteer_format: initial?.volunteer_format ?? "",
    chapter_id: initial?.chapter_id ?? (units.chapters.length === 1 ? units.chapters[0].id : ""),
    sub_chapter_id: initial?.sub_chapter_id ?? (units.subChapters.length === 1 ? units.subChapters[0].id : ""),
    designation: initial?.designation ?? "",
    date_of_birth: initial?.date_of_birth ?? "",
    start_date: initial?.start_date ?? "",
    status: initial?.status ?? "active",
    onboarding_status: initial?.onboarding_status ?? "not_started",
    current_responsibilities: initial?.current_responsibilities ?? "",
    notes: initial?.notes ?? "",
  });
  const [categories, setCategories] = useState<string[]>(() => initial?.category_ids ?? []);
  const [areaIds, setAreaIds] = useState<string[]>(() => initial?.support_area_ids ?? []);
  const [events, setEvents] = useState<RoleTagValue[]>(() => initialEvents.map((e) => ({ id: e.event_id, role: e.role_at_event ?? "" })));
  // optional new rating (Rating card): saved together with the volunteer, in the same transaction
  const [newRating, setNewRating] = useState<number | null>(null);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingEvent, setRatingEvent] = useState("");
  const [dups, setDups] = useState<Dup[]>([]);
  const [confirmDup, setConfirmDup] = useState(false);
  // Older volunteers may be missing the new required fields (or categories): ask for them.
  const otherArea = supportAreas.find((a) => a.is_other) ?? null;
  const isOther = !!otherArea && areaIds.includes(otherArea.id);
  const missingAtStart =
    edit && initial
      ? missingVolunteerFields(
          { ...(initial as unknown as Record<string, unknown>), category_ids: initial.category_ids ?? [], support_area_ids: initial.support_area_ids ?? [] },
          otherArea?.id,
        )
      : [];
  // event labels for the rating's "For event" list: the events chosen under "Events volunteered at"
  const eventLabels = new Map<string, string>([...eventOptions.map((o) => [o.id, o.label] as const), ...initialEvents.map((e) => [e.event_id, e.label] as const)]);
  const ratingEvents = events.map((e) => ({ id: e.id, label: eventLabels.get(e.id) ?? "Event" }));
  const fullName = () => [f.values.first_name, f.values.last_name].map((s) => s.trim()).filter(Boolean).join(" ");

  async function checkDuplicates() {
    const v = f.values;
    const name = fullName();
    if (!v.email && !(name && v.date_of_birth) && !v.phone) return;
    const res = await api<{ duplicates: Dup[] }>("/api/volunteers/check-duplicates", "POST", {
      full_name: name,
      email: v.email,
      phone: v.phone,
      date_of_birth: v.date_of_birth,
      exclude_id: initial?.id ?? "",
    });
    if (res.ok) setDups(res.data.duplicates);
  }

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    const body: Record<string, unknown> = { ...f.values };
    if (!isOther) body.support_area_other = "";
    if (!showDob) delete body.date_of_birth;
    if (!edit && confirmDup) body.confirm_not_duplicate = true;
    body.events = events.map((e) => ({ event_id: e.id, role_at_event: e.role }));
    body.category_ids = categories;
    body.support_area_ids = areaIds;
    // the rating's event must still be one of the chosen events
    body.rating =
      rating && newRating ? { rating: newRating, comment: ratingComment, event_id: events.some((e) => e.id === ratingEvent) ? ratingEvent : "" } : null;
    f.setBusy(true);
    const res = await api<{ id: string; volunteer_code?: string; duplicates?: Dup[] }>(edit ? `/api/volunteers/${initial!.id}` : "/api/volunteers", edit ? "PATCH" : "POST", body);
    f.setBusy(false);
    if (!res.ok) {
      f.setFormError(res.error);
      f.setErrors(res.fieldErrors ?? {});
      if (res.status === 409 && !edit) {
        await checkDuplicates();
        if (res.error.startsWith("Possible duplicate")) setConfirmDup(false);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const rated = rating && newRating ? ` · rating saved (${newRating}/5)` : "";
    toast(edit ? `Volunteer updated${rated}` : `Volunteer added${res.data.volunteer_code ? ` (${res.data.volunteer_code})` : ""}${rated}`);
    router.push(`/volunteers/${edit ? initial!.id : res.data.id}`);
    router.refresh();
  }

  const radio = (key: "hours_per_week" | "volunteer_format") => ({
    name: key,
    value: f.values[key],
    error: f.errors[key],
    onChange: (v: string) => {
      f.setValue(key, v);
      if (f.errors[key]) f.setErrors((er) => ({ ...er, [key]: "" }));
    },
  });

  // ---- Quick Summary (live) ----
  const name = fullName();
  const chosen = categoryOptions.filter((c) => categories.includes(c.id));
  const skills = splitSkills(f.values.skills);
  const location = [f.values.city, f.values.province, f.values.country].map((s) => s.trim()).filter(Boolean).join(", ");
  const eventCount = events.length + hiddenEvents;
  const requiredLeft = missingVolunteerFields({ ...f.values, category_ids: categories, support_area_ids: areaIds }, otherArea?.id).filter(
    (k) => k !== "support_area_other",
  ).length;
  const requiredTotal = VOLUNTEER_REQUIRED_TOTAL;
  const chosenAreas = supportAreas.filter((a) => areaIds.includes(a.id));

  const saveLabel = edit ? "Save changes" : "Add volunteer";

  return (
    <form onSubmit={save} noValidate aria-label={edit ? `Edit volunteer ${initial?.full_name ?? ""}` : "Add volunteer"}>
      {/* ---- top action bar ---- */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-slate-500">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden className="text-slate-300">/</span>}
              {b.href ? (
                <Link href={b.href} className="rounded hover:text-brand-700 hover:underline">{b.label}</Link>
              ) : (
                <span className="font-medium text-slate-700">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-900 text-white" aria-hidden>
            <Users className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[26px] font-bold leading-tight tracking-tight text-slate-900">Volunteer Profile</h1>
            <p className="mt-0.5 truncate text-sm text-slate-500">
              {edit ? (
                <>
                  Editing {initial?.full_name}
                  {initial?.volunteer_code ? ` · ${initial.volunteer_code}` : ""}
                </>
              ) : (
                "Add a new volunteer. Fields marked * are required."
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
          {edit && initial?.status !== "inactive" && (
            <ActionButton
              url={`/api/volunteers/${initial!.id}`}
              body={{ status: "inactive" }}
              variant="secondary"
              className="!border-rose-300 !text-rose-700 hover:!border-rose-400 hover:!bg-rose-50"
              label={
                <>
                  <UserX className="h-4 w-4" aria-hidden /> Deactivate
                </>
              }
              success="Volunteer deactivated"
              redirectTo={`/volunteers/${initial!.id}`}
              confirm={{
                title: `Deactivate ${initial!.full_name}?`,
                message: "The volunteer is kept for history but removed from open tasks. Active management roles must be ended first. Unsaved changes on this form are not saved.",
                confirmLabel: "Deactivate",
                danger: true,
              }}
            />
          )}
          <Button type="submit" loading={f.busy}>
            <Save className="h-4 w-4" aria-hidden /> {saveLabel}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ---- main form (about two-thirds) ---- */}
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <FormError message={f.formError} />
          {missingAtStart.length > 0 && (
            <div role="status" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
              <div>
                <p className="font-medium">Profile incomplete – please fill in:</p>
                <p className="mt-0.5">
                  {missingAtStart.map(missingFieldLabel).join(" · ")}
                </p>
                <p className="mt-1 text-xs text-amber-800">
                  {missingAtStart.includes("category_ids") || missingAtStart.includes("support_area_ids")
                    ? "Choose at least one volunteer category and one support area to save. Other missing fields can be filled in later; the profile stays marked incomplete until then."
                    : "You can still save now; the profile stays marked incomplete until these are filled in."}
                </p>
              </div>
            </div>
          )}
          {dups.length > 0 && (
            <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
              <p className="font-medium">Possible duplicate{dups.length > 1 ? "s" : ""} found</p>
              <ul className="mt-1 list-disc pl-5">
                {dups.map((d) => (
                  <li key={d.id}>
                    <Link href={`/volunteers/${d.id}`} target="_blank" className="underline">{d.full_name} ({d.volunteer_code})</Link> – {d.chapter_name} · {d.reason}
                  </li>
                ))}
              </ul>
              {!edit && !dups.some((d) => d.reason === "Same email") && (
                <label className="mt-3 flex items-center gap-2">
                  <input type="checkbox" checked={confirmDup} onChange={(e) => setConfirmDup(e.target.checked)} />
                  This is a different person – save anyway
                </label>
              )}
            </div>
          )}

          <Section id="volunteer-categories" icon={LayoutGrid} title={VOLUNTEER_CATEGORIES_LABEL} required>
            <CategoryPicker
              options={categoryOptions}
              value={categories}
              required
              error={f.errors.category_ids}
              onChange={(next) => {
                setCategories(next);
                if (f.errors.category_ids) f.setErrors((er) => ({ ...er, category_ids: "" }));
              }}
            />
          </Section>

          <Section id="personal-information" icon={User} title="Personal Information">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="First Name" required error={f.errors.first_name}><Input autoComplete="off" {...f.bind("first_name")} /></Field>
              <Field label="Last Name" required error={f.errors.last_name}><Input autoComplete="off" {...f.bind("last_name")} onBlur={checkDuplicates} /></Field>
              <Field label="Email" required error={f.errors.email}><Input type="email" autoComplete="off" {...f.bind("email")} onBlur={checkDuplicates} /></Field>
              <div className="grid grid-cols-[110px_1fr] gap-2">
                <Field label="Dial code" error={f.errors.phone_code}><Input placeholder="+1" inputMode="tel" {...f.bind("phone_code")} /></Field>
                <Field label="Phone Number" required error={f.errors.phone}><Input inputMode="tel" {...f.bind("phone")} onBlur={checkDuplicates} /></Field>
              </div>
              <Field label="Country" required error={f.errors.country}><Input autoComplete="off" {...f.bind("country")} /></Field>
              <Field label="City" required error={f.errors.city}><Input {...f.bind("city")} /></Field>
              <Field label="Province" error={f.errors.province} hint="Province or state"><Input {...f.bind("province")} /></Field>
            </div>
          </Section>

          <Section id="volunteer-groups" icon={Users} title="Volunteer Groups">
            <SupportAreaPicker
              label={SUPPORT_AREAS_LABEL}
              options={supportAreas}
              value={areaIds}
              required
              error={f.errors.support_area_ids}
              onChange={(next) => {
                setAreaIds(next);
                if (f.errors.support_area_ids) f.setErrors((er) => ({ ...er, support_area_ids: "" }));
              }}
              other={f.values.support_area_other}
              otherError={f.errors.support_area_other}
              onOtherChange={(t) => {
                f.setValue("support_area_other", t);
                if (f.errors.support_area_other) f.setErrors((er) => ({ ...er, support_area_other: "" }));
              }}
            />
          </Section>

          <Section id="professional-background" icon={Briefcase} title="Professional & Volunteer Background">
            <Field label="Current Occupation or Area of Study" required error={f.errors.profession}><Input {...f.bind("profession")} /></Field>
            <Field label="Skills, Experience, or Areas of Expertise" required error={f.errors.skills} hint="Separate skills with commas, e.g. Public speaking, Event planning, Fundraising">
              <Textarea rows={4} {...f.bind("skills")} />
            </Field>
          </Section>

          <Section id="volunteer-interests" icon={Clock} title="Volunteer Interests">
            <RadioGroup legend="Hours available per week" required columns={4} options={options(HOURS_PER_WEEK, HOURS_PER_WEEK_LABELS)} {...radio("hours_per_week")} />
          </Section>

          <Section id="volunteer-format" icon={MonitorSmartphone} title="Preferred Volunteer Format">
            <RadioGroup legend="Preferred volunteer format" required columns={3} options={options(VOLUNTEER_FORMATS, VOLUNTEER_FORMAT_LABELS)} {...radio("volunteer_format")} />
          </Section>

          <Section id="events" icon={CalendarDays} title="Events">
            <RoleTagSelect
              label="Events volunteered at"
              options={eventOptions.map((o) => ({ id: o.id, title: o.label, detail: o.detail, search: o.search }))}
              value={events}
              onChange={(next) => {
                setEvents(next);
                if (f.errors.events) f.setErrors((er) => ({ ...er, events: "" }));
              }}
              initialLabels={Object.fromEntries(initialEvents.map((e) => [e.event_id, e.label]))}
              placeholder="Search events by name, date or chapter…"
              rolePlaceholder="Role at event (optional)"
              noOptionsText="There are no events in your affiliation or chapter yet."
              hint="Optional. Choose every event this volunteer helped at; add a role such as Ticket desk, Stage or Hospitality if you like."
              error={f.errors.events ?? Object.entries(f.errors).find(([k, v]) => k.startsWith("events.") && v)?.[1]}
              footer={
                hiddenEvents > 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Also tagged on {hiddenEvents} event{hiddenEvents === 1 ? "" : "s"} outside your affiliation or chapter (kept as they are).
                  </p>
                ) : undefined
              }
            />
          </Section>

          <Section id="charity-chapter" icon={Building2} title="Charity & Chapter Assignment">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <UnitFields
                options={units}
                chapterId={f.values.chapter_id}
                subChapterId={f.values.sub_chapter_id}
                errors={f.errors}
                subRequired={requireSub}
                onChange={(c, s) => f.setValues((v) => ({ ...v, chapter_id: c, sub_chapter_id: s }))}
              />
              <Field label="Designation / role in team" error={f.errors.designation} hint="Management roles are managed under Management."><Input {...f.bind("designation")} /></Field>
              <Field label="Status" error={f.errors.status}>
                <Select {...f.bind("status")}>
                  {VOLUNTEER_STATUSES.map((s) => <option key={s} value={s}>{VOLUNTEER_STATUS_LABELS[s]}</option>)}
                </Select>
              </Field>
              <Field label="SOP / onboarding status" error={f.errors.onboarding_status}>
                <Select {...f.bind("onboarding_status")}>
                  {ONBOARDING_STATUSES.map((s) => <option key={s} value={s}>{ONBOARDING_LABELS[s]}</option>)}
                </Select>
              </Field>
              <Field label="Volunteer since (start date)" error={f.errors.start_date}><Input type="date" {...f.bind("start_date")} /></Field>
              {showDob && (
                <Field label="Date of birth" error={f.errors.date_of_birth} hint="Used for age analytics; visible only to leads and administrators.">
                  <Input type="date" max={new Date().toISOString().slice(0, 10)} {...f.bind("date_of_birth")} onBlur={checkDuplicates} />
                </Field>
              )}
            </div>
            <Field label="Current responsibilities" error={f.errors.current_responsibilities}><Textarea rows={3} {...f.bind("current_responsibilities")} /></Field>
            <Field label="Administrative notes" error={f.errors.notes} hint="Not visible to read-only users.">
              <Textarea rows={3} {...f.bind("notes")} />
            </Field>
          </Section>

          {rating && (
            <Section id="rating" icon={Star} title="Rating">
              {edit && (
                <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                  <span>Current rating:</span>
                  <RatingStars rating={rating.current} />
                  <RatingAverage average={rating.average} count={rating.count} />
                </div>
              )}
              <div>
                <span id="rating-label" className="mb-1.5 flex items-center text-[13px] font-medium text-slate-700">
                  {edit ? "Add a new rating (optional)" : "Rating (optional)"}
                  <InfoTip text={RATING_INFO} />
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <StarPicker
                    value={newRating}
                    onChange={(n) => {
                      setNewRating(n);
                      if (f.errors["rating.rating"]) f.setErrors((er) => ({ ...er, "rating.rating": "" }));
                    }}
                    label={edit ? "Add a new rating" : "Rating"}
                    describedBy="rating-hint"
                  />
                  {newRating && (
                    <button
                      type="button"
                      className="rounded text-sm font-medium text-brand-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      onClick={() => {
                        setNewRating(null);
                        setRatingComment("");
                        setRatingEvent("");
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <span
                  id="rating-hint"
                  className={f.errors["rating.rating"] ? "mt-1 block text-xs font-medium text-red-600" : "mt-1 block text-xs text-slate-500"}
                >
                  {f.errors["rating.rating"] ||
                    (edit
                      ? "Leave empty to keep the ratings as they are. A new rating is added to the history and becomes the displayed rating."
                      : "Optional. Click a star, or use the arrow keys and press Enter. Leave empty if you have not worked with this volunteer yet.")}
                </span>
              </div>
              {newRating && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field
                    label="For event (optional)"
                    error={f.errors["rating.event_id"] || f.errors.event_id}
                    hint={ratingEvents.length ? undefined : "Choose events under “Events volunteered at” to rate the volunteer for one of them."}
                  >
                    <Select value={events.some((e) => e.id === ratingEvent) ? ratingEvent : ""} onChange={(e) => setRatingEvent(e.target.value)} disabled={!ratingEvents.length}>
                      <option value="">General rating – no specific event</option>
                      {ratingEvents.map((ev) => <option key={ev.id} value={ev.id}>{ev.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Rating comment (optional)" hint="Internal – not visible to read-only users." error={f.errors["rating.comment"]} className="sm:col-span-2">
                    <Textarea rows={2} maxLength={1000} value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} />
                  </Field>
                </div>
              )}
            </Section>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
            <Button type="submit" loading={f.busy}>
              <Save className="h-4 w-4" aria-hidden /> {saveLabel}
            </Button>
          </div>
        </div>

        {/* ---- Quick Summary (desktop: sticky on the right; updates live) ---- */}
        <aside aria-labelledby="quick-summary-heading" className="hidden lg:block">
          <div className="sticky top-20 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
            <div className="flex items-center gap-2.5 bg-brand-50 px-5 py-3.5 text-brand-900">
              <BarChart3 className="h-5 w-5 shrink-0" aria-hidden />
              <h2 id="quick-summary-heading" className="font-display text-[15px] font-semibold">Quick Summary</h2>
            </div>
            <div className="p-5">
              <div className="mb-3 flex items-center gap-3">
                <Avatar name={name || "?"} />
                <div className="min-w-0">
                  <p className="truncate font-display font-semibold text-slate-900">{name || <span className="text-slate-400">New volunteer</span>}</p>
                  <p className="truncate text-xs text-slate-500">{f.values.email || "No email yet"}</p>
                </div>
              </div>
              <dl className="divide-y divide-slate-100">
                <SummaryRow icon={LayoutGrid} label="Categories selected" value={chosen.length} muted={!chosen.length} />
                <SummaryRow icon={Users} label="Support areas" value={chosenAreas.length || "—"} muted={!chosenAreas.length} />
                <SummaryRow icon={Sparkles} label="Skills / expertise" value={skills.length ? skills.length : "—"} muted={!skills.length} />
                <SummaryRow icon={Clock} label="Hours per week" value={optionLabel(HOURS_PER_WEEK_LABELS, f.values.hours_per_week) || "—"} muted={!f.values.hours_per_week} />
                <SummaryRow icon={MonitorSmartphone} label="Preferred format" value={optionLabel(VOLUNTEER_FORMAT_LABELS, f.values.volunteer_format) || "—"} muted={!f.values.volunteer_format} />
                <SummaryRow icon={MapPin} label="Location" value={location || "—"} muted={!location} />
                <SummaryRow icon={CalendarDays} label="Events tagged" value={eventCount} muted={!eventCount} />
                {rating && (
                  <SummaryRow
                    icon={Star}
                    label={edit ? "New rating" : "Rating"}
                    value={newRating ? <RatingStars rating={newRating} /> : "Not rated"}
                    muted={!newRating}
                  />
                )}
              </dl>
              {chosen.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Selected categories">
                  {chosen.map((c) => (
                    <li key={c.id} className="max-w-full"><CategoryChip category={c} size="sm" /></li>
                  ))}
                </ul>
              )}
              <div className="mt-4 rounded-xl bg-slate-50 p-3">
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-700">Required fields</span>
                  <span className="tabular-nums text-slate-600">{requiredTotal - Math.min(requiredLeft, requiredTotal)} of {requiredTotal}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200" aria-hidden>
                  <div
                    className={clsx("h-2 rounded-full transition-all", requiredLeft ? "bg-brand-500" : "bg-green-600")}
                    style={{ width: `${Math.round(((requiredTotal - Math.min(requiredLeft, requiredTotal)) / requiredTotal) * 100)}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{requiredLeft ? `${requiredLeft} still to fill in` : "All required fields are filled in"}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
}
