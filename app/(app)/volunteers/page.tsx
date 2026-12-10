import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listVolunteers, volunteerPlaceOptions } from "@/lib/data/volunteers";
import { listSupportAreas } from "@/lib/data/support-areas";
import { listVolunteerCategories } from "@/lib/data/volunteer-categories";
import { getUnitOptions } from "@/lib/data/units";
import { programOptions } from "@/lib/data/programs";
import { listWorkAreas } from "@/lib/data/work-areas";
import { eventOptions } from "@/lib/data/event-volunteers";
import { canWrite, canManageUnit, canViewRatings } from "@/lib/permissions";
import { MEMBER_LEVELS, MEMBER_LEVEL_LABELS, MEMBER_TYPES, MEMBER_TYPE_LABELS } from "@/lib/constants";
import { RATING_FILTERS, RATING_FILTER_LABELS, HOURS_PER_WEEK, HOURS_PER_WEEK_LABELS, ONBOARDING_LABELS, ONBOARDING_STATUSES, VOLUNTEER_FORMATS, VOLUNTEER_FORMAT_LABELS, VOLUNTEER_STATUSES, VOLUNTEER_STATUS_LABELS } from "@/lib/constants";
import { dateParam, enumParam, qs, strParam, uuidListParam, uuidParam } from "@/lib/page-helpers";
import { LinkButton, PageHeader, Pagination, ViewToggle } from "@/components/ui";
import { VolunteerCards, VolunteerTable } from "@/components/tables";
import { FilterBar } from "@/components/client/filter-bar";
import { ExportButton } from "@/components/client/export-button";

export const metadata = { title: "Volunteers" };

type SP = Record<string, string | undefined>;

export default async function VolunteersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await requireUser();
  // star ratings are internal: no rating filter, sort or column for Viewer / read-only users
  const showRatings = canViewRatings(user);
  const filters = {
    q: strParam(sp.q),
    chapterId: uuidParam(sp.chapter),
    subChapterId: uuidParam(sp.sub),
    status: enumParam(sp.status, VOLUNTEER_STATUSES),
    onboarding: enumParam(sp.onboarding, ONBOARDING_STATUSES),
    // Support area filter: volunteers who chose ANY of the chosen areas (?support_area=id1,id2)
    supportAreaIds: uuidListParam(sp.support_area),
    // Category filter: volunteers in ANY of the chosen categories (?category=id1,id2)
    categoryIds: uuidListParam(sp.category),
    memberType: enumParam(sp.member_type, MEMBER_TYPES),
    // Affiliation / Chapter; empty = any level
    memberLevel: enumParam(sp.member_level, MEMBER_LEVELS),
    hours: enumParam(sp.hours, HOURS_PER_WEEK),
    format: enumParam(sp.format, VOLUNTEER_FORMATS),
    country: strParam(sp.country),
    province: strParam(sp.province),
    incomplete: sp.incomplete === "1",
    rating: showRatings ? enumParam(sp.rating, RATING_FILTERS) : null,
    designation: strParam(sp.designation),
    programId: uuidParam(sp.program),
    workAreaId: uuidParam(sp.work_area),
    eventId: uuidParam(sp.event),
    from: dateParam(sp.from),
    to: dateParam(sp.to),
  };
  const sorts = (["name", "code", "chapter", "start", "updated", "status", "events", "rating"] as const).filter((k) => showRatings || k !== "rating");
  const sort = enumParam(sp.sort, sorts) ?? "name";
  const view = sp.view === "grid" ? "grid" : "list";
  // optional "Events" column (number of events each volunteer helped at); always shown when sorting by it
  const showEvents = sp.cols === "events" || sort === "events";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await listVolunteers(user, filters, { sort, dir, page, pageSize: 25 });
  const units = await getUnitOptions(user, "read");
  const programs = await programOptions();
  const workAreas = await listWorkAreas(true);
  const places = await volunteerPlaceOptions(user);
  const supportAreas = await listSupportAreas(true);
  const categories = await listVolunteerCategories(true);
  const events = await eventOptions(user);
  const base: Record<string, string | undefined> = { ...sp };
  delete base.page;

  /** `first`: direction of the first click (ratings: best first) */
  const sortLink = (key: string, label: string, first: "asc" | "desc" = "asc") => {
    const active = sort === key;
    const nextDir = active ? (dir === "asc" ? "desc" : "asc") : first;
    return (
      <Link key={key} href={`/volunteers${qs(base, { sort: key, dir: nextDir, page: null })}`} className={active ? "font-semibold text-brand-700" : "text-slate-600 hover:text-brand-700"}>
        {label}{active ? (dir === "asc" ? " ↑" : " ↓") : ""}
      </Link>
    );
  };

  return (
    <>
      <PageHeader
        title="Volunteers"
        description="Directory of all volunteers in your affiliations and chapters. Click a name to open the full profile."
        actions={
          <>
            <ExportButton entity="volunteers" />
            {canWrite(user) && <LinkButton href="/volunteers/new">Add volunteer</LinkButton>}
          </>
        }
      />
      <FilterBar
        fields={[
          { name: "q", label: "Search", type: "text", placeholder: "Name, email, phone or ID…" },
          { name: "chapter", label: "Affiliations", type: "select", resets: ["sub"], options: units.chapters.map((c) => ({ value: c.id, label: c.name })) },
          { name: "sub", label: "Chapters", type: "select", dependsOn: "chapter", options: units.subChapters.map((s) => ({ value: s.id, label: s.name, parent: s.chapter_id })) },
          {
            name: "category",
            label: "Categories",
            type: "multiselect",
            options: categories.map((c) => ({ value: c.id, label: c.is_active ? c.name : `${c.name} (deactivated)` })),
          },
          {
            name: "member_type",
            label: "Member types",
            type: "select",
            emptyLabel: "All member types",
            options: MEMBER_TYPES.map((t) => ({ value: t, label: `${MEMBER_TYPE_LABELS[t]} members` })),
          },
          {
            name: "member_level",
            label: "Member level",
            type: "select",
            emptyLabel: "Member level: any",
            options: MEMBER_LEVELS.map((l) => ({ value: l, label: `${MEMBER_LEVEL_LABELS[l]} members` })),
          },
          { name: "support_area", label: "Support areas", type: "multiselect", options: supportAreas.map((a) => ({ value: a.id, label: a.is_active ? a.name : `${a.name} (deactivated)` })) },
          { name: "hours", label: "Hours per week", type: "select", options: HOURS_PER_WEEK.map((s) => ({ value: s, label: HOURS_PER_WEEK_LABELS[s] })) },
          { name: "format", label: "Formats", type: "select", options: VOLUNTEER_FORMATS.map((s) => ({ value: s, label: VOLUNTEER_FORMAT_LABELS[s] })) },
          { name: "country", label: "Countries", type: "select", options: places.countries.map((c) => ({ value: c, label: c })) },
          { name: "province", label: "Provinces", type: "select", options: places.provinces.map((c) => ({ value: c, label: c })) },
          ...(showRatings
            ? [{ name: "rating", label: "Ratings", type: "select" as const, emptyLabel: "All ratings", options: RATING_FILTERS.map((r) => ({ value: r, label: RATING_FILTER_LABELS[r] })) }]
            : []),
          { name: "incomplete", label: "Profiles", type: "select", emptyLabel: "All profiles", options: [{ value: "1", label: "Profile incomplete" }] },
          { name: "status", label: "Statuses", type: "select", options: VOLUNTEER_STATUSES.map((s) => ({ value: s, label: VOLUNTEER_STATUS_LABELS[s] })) },
          { name: "onboarding", label: "Onboarding", type: "select", options: ONBOARDING_STATUSES.map((s) => ({ value: s, label: ONBOARDING_LABELS[s] })) },
          { name: "program", label: "Programs", type: "select", options: programs.map((p) => ({ value: p.id, label: p.name })) },
          // with a program: exactly that program's team in the work area; without: that work area in any program
          { name: "work_area", label: "Work areas", type: "select", options: workAreas.map((w) => ({ value: w.id, label: w.is_active ? w.name : `${w.name} (deactivated)` })) },
          { name: "event", label: "Events", type: "combobox", placeholder: "Search events by name, date or chapter…", options: events.map((e) => ({ value: e.id, label: e.label })) },
          { name: "designation", label: "Role / designation", type: "text", placeholder: "Role / designation…" },
          { name: "from", label: "Since ≥", type: "date" },
          { name: "to", label: "Since ≤", type: "date" },
        ]}
      />
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="text-slate-500">Sort by:</span>
        {sortLink("name", "Name")}
        {sortLink("code", "Volunteer ID")}
        {sortLink("chapter", "Affiliation / Chapter")}
        {sortLink("start", "Volunteer since")}
        {sortLink("status", "Status")}
        {sortLink("updated", "Last updated")}
        {showRatings && sortLink("rating", "Rating", "desc")}
        {showEvents && sortLink("events", "Events")}
        <span className="ml-auto flex items-center gap-3">
          {view === "list" && (
            <Link
              href={`/volunteers${qs(base, { cols: showEvents ? null : "events", ...(sort === "events" ? { sort: null, dir: null } : {}) })}`}
              className="text-xs text-slate-500 hover:text-brand-700"
              scroll={false}
            >
              {showEvents ? "Hide Events column" : "Show Events column"}
            </Link>
          )}
          <ViewToggle view={view} gridHref={`/volunteers${qs(base, { view: "grid" })}`} listHref={`/volunteers${qs(base, { view: null })}`} />
        </span>
      </div>
      {view === "grid" ? (
        <VolunteerCards
          manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)}
          rows={data.rows}
          showRating={showRatings}
          empty="No volunteers match these filters."
        />
      ) : (
        <VolunteerTable
          manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)}
          rows={data.rows}
          showEvents={showEvents}
          showRating={showRatings}
          empty="No volunteers match these filters."
        />
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} hrefFor={(p) => `/volunteers${qs(base, { page: p })}`} />
    </>
  );
}
