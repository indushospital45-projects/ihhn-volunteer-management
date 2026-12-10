import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getVolunteer } from "@/lib/data/volunteers";
import { listLeadership } from "@/lib/data/leadership";
import { listTasks } from "@/lib/data/tasks";
import { recentActivity } from "@/lib/data/analytics";
import { listActivities, type ActivityRow } from "@/lib/data/program-plans";
import { programsForVolunteer } from "@/lib/data/program-assignments";
import { eventsForVolunteer } from "@/lib/data/event-volunteers";
import { canManageUnit, canRateVolunteer, canViewDob, canViewRatings, isOwnVolunteerRecord } from "@/lib/permissions";
import { ratingHistory } from "@/lib/data/ratings";
import { RatingAverage, RatingStars } from "@/components/rating";
import { RateVolunteerPanel } from "@/components/forms/rating-form";
import { HOURS_PER_WEEK_LABELS, monthEnd, monthLabel, ONBOARDING_LABELS, optionLabel, planMonthStart, VOLUNTEER_FORMAT_LABELS, type OnboardingStatus } from "@/lib/constants";
import { ageFromDob, formatDate, formatDateTime, phoneDisplay, yearsSince } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, Card, cn, DetailList, EmptyState, LinkButton, PageHeader, ProgressBar, StatusBadge, Table, Tabs, Td, Th } from "@/components/ui";
import { ActivityList, LeadershipTable, TaskTable, VolunteerDeleteButton } from "@/components/tables";
import { ActivityTable } from "@/components/plan-views";
import { ActionButton } from "@/components/client/action-button";
import { CategoryChips } from "@/components/category-chips";
import { listUnitMembers } from "@/lib/data/unit-members";
import { MembershipsList } from "@/components/member-views";

export default async function VolunteerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; from?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const v = await getVolunteer(user, id);
  if (!v) notFound();
  const tab = sp.tab === "plan" ? "plan" : "profile";
  const manage = canManageUnit(user, v.chapter_id, v.sub_chapter_id);
  // ratings are internal (hidden from Viewers); leads rate their own unit, nobody rates their own volunteer record
  const showRatings = canViewRatings(user);
  const ownRecord = isOwnVolunteerRecord(user, v.email);
  const canRate = canRateVolunteer(user, v.chapter_id, v.sub_chapter_id) && !ownRecord;
  const age = ageFromDob(v.date_of_birth);
  const years = yearsSince(v.start_date);
  /** how an activity reaches this volunteer */
  const via = (a: ActivityRow) => {
    const direct = a.tags.find((t) => t.kind === "volunteer" && t.id === id);
    if (direct) return direct.work_areas.length ? `Tagged directly · ${direct.work_areas.map((w) => w.name).join(", ")}` : "Tagged directly";
    const sub = a.tags.find((t) => t.kind === "sub_chapter" && t.id === v.sub_chapter_id);
    if (sub) return `Via the ${v.sub_chapter_name} team`;
    return `Via the whole ${v.chapter_name} chapter`;
  };

  let body: React.ReactNode;
  if (tab === "profile") {
    const leadership = await listLeadership(user, { volunteerId: id });
    const tasks = await listTasks(user, { assigneeId: id }, { pageSize: 50 });
    const activity = await recentActivity(user, { entityType: "volunteer", entityId: id, limit: 30 });
    const programActivities = await listActivities(user, { volunteerId: id });
    const taggedOn = await programsForVolunteer(id);
    const events = await eventsForVolunteer(user, id);
    const ratings = await ratingHistory(user, id);
    const memberships = await listUnitMembers(user, { volunteerId: id });
    const open = programActivities.filter((a) => a.status === "not_started" || a.status === "in_progress");
    body = (
      <>
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Contact" className="lg:col-span-1">
            <DetailList
              items={[
                { label: "Email", value: v.email ? <a href={`mailto:${v.email}`} className="text-brand-700 hover:underline">{v.email}</a> : "—" },
                { label: "Phone / WhatsApp", value: phoneDisplay(v.phone_code, v.phone) },
                { label: "Country", value: v.country ?? "—" },
                { label: "City", value: v.city ?? "—" },
                { label: "Province", value: v.province ?? "—" },
                ...(canViewDob(user) ? [{ label: "Date of birth", value: v.date_of_birth ? `${formatDate(v.date_of_birth)} (age ${age})` : "—" }] : []),
              ]}
            />
          </Card>
          <Card title="Volunteer profile" className="lg:col-span-3" actions={v.profile_incomplete && manage ? <LinkButton href={`/volunteers/${id}/edit`} variant="secondary">Complete profile</LinkButton> : undefined}>
            <DetailList
              items={[
                {
                  label: "Volunteer Categories",
                  value: (
                    <CategoryChips
                      categories={v.categories}
                      empty={<span className="text-amber-700">Not chosen yet{manage ? " – choose at least one when editing" : ""}</span>}
                    />
                  ),
                },
                { label: "First Name", value: v.first_name ?? "—" },
                { label: "Last Name", value: v.last_name ?? "—" },
                {
                  label: "Which area would you like to support?",
                  value: v.support_areas.length ? (
                    <ul className="flex flex-wrap gap-1.5" aria-label="Support areas">
                      {v.support_areas.map((a) => (
                        <li
                          key={a.id}
                          className="inline-flex max-w-full items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800"
                        >
                          <span className="truncate">
                            {a.is_other ? `${a.name} – ${v.support_area_other ?? "not described"}` : a.name}
                            {!a.is_active && <span className="font-normal text-slate-500"> (no longer offered)</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-amber-700">Not chosen yet{manage ? " – choose at least one when editing" : ""}</span>
                  ),
                },
                { label: "Current Occupation or Area of Study", value: v.profession ?? "—" },
                { label: "Skills, Experience, or Areas of Expertise", value: v.skills ? <span className="whitespace-pre-line">{v.skills}</span> : "—" },
                { label: "Hours available per week", value: optionLabel(HOURS_PER_WEEK_LABELS, v.hours_per_week) || "—" },
                { label: "Preferred volunteer format", value: optionLabel(VOLUNTEER_FORMAT_LABELS, v.volunteer_format) || "—" },
              ]}
            />
          </Card>
          <Card title="Affiliation & Chapter assignment" className="lg:col-span-2">
            <DetailList
              items={[
                { label: "Affiliation", value: <Link href={`/chapters/${v.chapter_id}`} className="text-brand-700 hover:underline">{v.chapter_name}</Link> },
                { label: "Chapter", value: v.sub_chapter_id ? <Link href={`/sub-chapters/${v.sub_chapter_id}`} className="text-brand-700 hover:underline">{v.sub_chapter_name}</Link> : "Affiliation level" },
                { label: "Designation", value: v.designation ?? "—" },
                { label: "Volunteer since", value: v.start_date ? `${formatDate(v.start_date)} (${years} yr${years === 1 ? "" : "s"})` : "—" },
                { label: "SOP / onboarding", value: ONBOARDING_LABELS[v.onboarding_status as OnboardingStatus] ?? v.onboarding_status },
                {
                  label: "Programs & work areas",
                  value: taggedOn.length ? (
                    <ul className="space-y-0.5">
                      {taggedOn.map((t) => (
                        <li key={t.program_id}>
                          <Link href={`/programs/${t.program_id}?tab=team`} className="text-brand-700 hover:underline">{t.program_name}</Link>
                          {" – "}
                          {t.areas.map((a, i) => (
                            <span key={a.name}>
                              {i > 0 && ", "}
                              {a.name}
                              {a.is_area_lead && <span className="font-medium text-amber-700"> (area lead)</span>}
                            </span>
                          ))}
                          {t.is_archived && <span className="text-xs text-slate-500"> · archived</span>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    "Not assigned to any program (volunteers are assigned per work area on the Program pages)"
                  ),
                },
                { label: "Current responsibilities", value: v.current_responsibilities ?? "—" },
                ...(v.notes ? [{ label: "Administrative notes", value: <span className="whitespace-pre-wrap">{v.notes}</span> }] : []),
              ]}
            />
            <p className="mt-4 text-xs text-slate-400">Created {formatDateTime(v.created_at)} · Last updated {formatDateTime(v.updated_at)}</p>
          </Card>
          {showRatings && (
            <Card title="Rate volunteer" className="lg:col-span-1">
              <div className="mb-4 flex flex-col gap-1 border-b border-slate-100 pb-3">
                <RatingStars rating={v.current_rating} size="md" />
                <RatingAverage average={v.average_rating} count={v.rating_count} />
              </div>
              {canRate ? (
                <RateVolunteerPanel volunteerId={id} name={v.full_name} events={events.events.map((e) => ({ id: e.event_id, label: e.label }))} />
              ) : (
                <p className="text-sm text-slate-500">
                  {ownRecord ? "You cannot rate your own volunteer record." : "You can rate volunteers in your own affiliation or chapter only."}
                </p>
              )}
            </Card>
          )}
        </div>
        <div className="mt-6 space-y-6">
          <Card
            title={`Program activities (${open.length} open)`}
            actions={<Link href={`/volunteers/${id}?tab=plan`} className="text-xs text-brand-700 hover:underline">12-month view</Link>}
          >
            <ActivityTable rows={programActivities} via={via} empty="Not tagged on any program plan activity." />
          </Card>
          <Card
            title={`Events (${events.events.length + events.hidden})`}
            actions={manage ? <Link href={`/volunteers/${id}/edit`} className="text-xs text-brand-700 hover:underline">Edit events</Link> : undefined}
          >
            {events.events.length === 0 ? (
              events.hidden ? null : <p className="text-sm text-slate-500">Not tagged on any event yet.</p>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Event</Th>
                    <Th>Date</Th>
                    <Th>Chapter</Th>
                    <Th>Role at event</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.events.map((e) => (
                    <tr key={e.event_id}>
                      <Td><Link href={`/events/${e.event_id}`} className="font-medium text-brand-700 hover:underline">{e.event_name}</Link></Td>
                      <Td className="whitespace-nowrap">{formatDate(e.event_date)}</Td>
                      <Td>
                        <Link href={`/sub-chapters/${e.sub_chapter_id}`} className="hover:underline">{e.sub_chapter_name}</Link>
                        <span className="text-xs text-slate-400"> · {e.chapter_name}</span>
                      </Td>
                      <Td>{e.role_at_event ?? "—"}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {events.hidden > 0 && (
              <p className="mt-2 text-xs text-slate-500">
                {events.hidden} more event{events.hidden === 1 ? "" : "s"} outside your affiliation or chapter.
              </p>
            )}
          </Card>
          {showRatings && (
            <Card
              title={`Rating history (${ratings.length})`}
              actions={<RatingAverage average={v.average_rating} count={v.rating_count} />}
            >
              {ratings.length === 0 ? (
                <p className="text-sm text-slate-500">Not rated yet.</p>
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Rating</Th>
                      <Th>Comment</Th>
                      <Th>Event</Th>
                      <Th>Rated by</Th>
                      <Th>Date</Th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ratings.map((r) => (
                      <tr key={r.id}>
                        <Td><RatingStars rating={r.rating} /></Td>
                        <Td>{r.comment ? <span className="whitespace-pre-line">{r.comment}</span> : <span className="text-slate-400">—</span>}</Td>
                        <Td>
                          {r.event_id ? (
                            <Link href={`/events/${r.event_id}?tab=volunteers`} className="text-brand-700 hover:underline">{r.event_label}</Link>
                          ) : (
                            r.event_label ?? <span className="text-slate-400">General</span>
                          )}
                        </Td>
                        <Td>{r.rated_by_name ?? <span className="text-slate-400">Removed user</span>}</Td>
                        <Td className="whitespace-nowrap">{formatDateTime(r.created_at)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          )}
          <Card title={`Memberships (${memberships.filter((m) => m.status === "active").length} active)`}>
            <MembershipsList rows={memberships} />
          </Card>
          <Card title="Management roles">
            <LeadershipTable rows={leadership} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} empty="No management roles." />
          </Card>
          <Card title="Tasks assigned">
            <TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={tasks.rows} empty="No tasks assigned." />
          </Card>
          <Card title="Activity history">
            <ActivityList items={activity} />
          </Card>
        </div>
      </>
    );
  } else {
    body = await VolunteerPlan();
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: v.full_name }]}
        title={v.full_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{v.volunteer_code}</span>
            <StatusBadge status={v.status} />
            {v.profile_incomplete && <Badge tone="orange">Profile incomplete</Badge>}
            {v.leadership && <span className="text-accent-600">{v.leadership}</span>}
            {showRatings && (
              <span className="flex items-center gap-2">
                <RatingStars rating={v.current_rating} />
                <RatingAverage average={v.average_rating} count={v.rating_count} />
              </span>
            )}
          </span>
        }
        actions={
          manage && (
            <>
              <LinkButton href={`/volunteers/${id}/edit`}>Edit</LinkButton>
              {v.status === "inactive" ? (
                <ActionButton url={`/api/volunteers/${id}`} body={{ status: "active" }} label="Reactivate" success="Volunteer reactivated" />
              ) : (
                <ActionButton
                  url={`/api/volunteers/${id}`}
                  body={{ status: "inactive" }}
                  label="Deactivate"
                  success="Volunteer deactivated"
                  confirm={{
                    title: `Deactivate ${v.full_name}?`,
                    message: "The volunteer is kept for history but removed from open tasks. Active management roles must be ended first.",
                    confirmLabel: "Deactivate",
                    danger: true,
                  }}
                />
              )}
              <VolunteerDeleteButton id={id} name={v.full_name} status={v.status} redirectTo="/volunteers" size="md" />
            </>
          )
        }
      />
      <Tabs
        active={tab}
        tabs={[
          { key: "profile", label: "Profile", href: `/volunteers/${id}` },
          { key: "plan", label: "12-Month Plan", href: `/volunteers/${id}?tab=plan` },
        ]}
      />
      {body}
    </>
  );

  /** 12-Month Volunteer Plan: program activities and tasks month by month, starting this month (or ?from=YYYY-MM). */
  async function VolunteerPlan() {
    const now = new Date();
    const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const from = sp.from && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.from) ? `${sp.from}-01` : current;
    const last = monthEnd(planMonthStart(from, 12));
    const activities = await listActivities(user, { volunteerId: id, dueFrom: from, dueTo: last });
    const tasks = (await listTasks(user, { assigneeId: id, dueFrom: from, dueTo: last }, { pageSize: 200 })).rows;
    const shift = (n: number) => planMonthStart(from, n + 1).slice(0, 7);
    const today = now.toISOString().slice(0, 10);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            {monthLabel(from)} – {monthLabel(planMonthStart(from, 12))} · {activities.length} program activit{activities.length === 1 ? "y" : "ies"} · {tasks.length} task{tasks.length === 1 ? "" : "s"} with a due date
          </p>
          <div className="flex gap-1">
            <LinkButton variant="secondary" size="sm" href={`/volunteers/${id}?tab=plan&from=${shift(-12)}`}>← Previous 12 months</LinkButton>
            {from !== current && <LinkButton variant="ghost" size="sm" href={`/volunteers/${id}?tab=plan`}>This month</LinkButton>}
            <LinkButton variant="secondary" size="sm" href={`/volunteers/${id}?tab=plan&from=${shift(12)}`}>Next 12 months →</LinkButton>
          </div>
        </div>
        {activities.length === 0 && tasks.length === 0 ? (
          <EmptyState title="Nothing planned in these 12 months" description="Program plan activities this volunteer is tagged on (directly or through their team), and tasks assigned to them, appear here by due month." />
        ) : (
          <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
              const start = planMonthStart(from, n);
              const end = monthEnd(start);
              const isNow = today >= start && today <= end;
              const acts = activities.filter((a) => a.effective_due >= start && a.effective_due <= end);
              const tks = tasks.filter((t) => t.due_date && t.due_date >= start && t.due_date <= end);
              return (
                <li key={n} className={cn("rounded-2xl border p-4 shadow-card", isNow ? "border-brand-300 bg-brand-50/50 ring-2 ring-brand-200" : "border-slate-200/80 bg-white")}>
                  <h3 className="mb-2 font-display text-[15px] font-semibold text-slate-900">
                    {monthLabel(start)} {isNow && <span className="ml-1 align-middle"><Badge tone="blue">This month</Badge></span>}
                  </h3>
                  {acts.length === 0 && tks.length === 0 ? (
                    <p className="text-xs text-slate-400">Nothing due</p>
                  ) : (
                    <ul className="space-y-2">
                      {acts.map((a) => (
                        <li key={a.id} className={cn("rounded-xl border px-3 py-2 text-sm transition hover:-translate-y-px hover:shadow-sm", a.is_overdue ? "border-rose-200 bg-rose-50/50" : "border-slate-200/80")}>
                          <div className="flex items-start justify-between gap-2">
                            <Link href={`/programs/${a.program_id}?tab=plan#activity-${a.id}`} className="font-medium text-brand-700 hover:underline">{a.title}</Link>
                            {a.is_overdue ? <Badge tone="red">Overdue</Badge> : <StatusBadge status={a.status} />}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {a.program_name}{a.work_area_name ? ` · ${a.work_area_name}` : ""} · {a.due_date ? `due ${formatDate(a.due_date)}` : "during the month"}
                          </p>
                          <p className="text-[11px] text-slate-400">{via(a)}</p>
                          {a.status !== "skipped" && <div className="mt-1.5"><ProgressBar value={a.status === "completed" ? 100 : a.progress} tone={a.is_overdue ? "bad" : a.status === "completed" ? "good" : "brand"} /></div>}
                        </li>
                      ))}
                      {tks.map((t) => (
                        <li key={t.id} className={cn("rounded-xl border border-dashed px-3 py-2 text-sm", t.is_overdue ? "border-rose-200 bg-rose-50/40" : "border-slate-200")}>
                          <div className="flex items-start justify-between gap-2">
                            <Link href={`/tasks/${t.id}`} className="font-medium text-slate-800 hover:underline">{t.title}</Link>
                            {t.is_overdue ? <Badge tone="red">Overdue</Badge> : <StatusBadge status={t.status} />}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">Task{t.program_name ? ` · ${t.program_name}` : ""} · due {formatDate(t.due_date)}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    );
  }
}
