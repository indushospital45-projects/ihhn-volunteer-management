import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ApiError, errorResponse, notFound } from "@/lib/api";
import { canViewAdminNotes, canViewContactDetails, canViewDob, canViewRatings } from "@/lib/permissions";
import { listProgramTeams } from "@/lib/data/program-assignments";
import { exportVolunteers } from "@/lib/data/volunteers";
import { eventNamesByVolunteer } from "@/lib/data/event-volunteers";
import { eventSponsors, listEvents, ticketCategories } from "@/lib/data/events";
import { exportTasks } from "@/lib/data/tasks";
import { listChapters, listSubChapters } from "@/lib/data/units";
import { listLeadership } from "@/lib/data/leadership";
import { listPrograms } from "@/lib/data/programs";
import { workAreasByProgram } from "@/lib/data/work-areas";
import { listActivities, planSummaries, type TagGroup } from "@/lib/data/program-plans";
import { ageComparison, type AgeLevel } from "@/lib/data/analytics";
import { audit } from "@/lib/audit";
import { UUID_RE, uuidListParam } from "@/lib/page-helpers";
import { RATING_FILTERS, ratingText, HOURS_PER_WEEK_LABELS, optionLabel, VOLUNTEER_FORMAT_LABELS, monthLabel, ONBOARDING_LABELS, PROGRAM_DURATIONS, PLAN_ACTIVITY_STATUS_LABELS, type PlanActivityStatus, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS, VOLUNTEER_STATUS_LABELS, type OnboardingStatus, type TaskPriority, type TaskStatus, type VolunteerStatus } from "@/lib/constants";
import { ageFromDob, yearsSince } from "@/lib/format";
import { listUnitMembers } from "@/lib/data/unit-members";
import { MEMBER_LEVELS, MEMBER_LEVEL_LABELS, MEMBER_STATUS_LABELS, MEMBER_TYPES, MEMBER_TYPE_LABELS, type MemberStatus, type MemberType } from "@/lib/constants";

export const maxDuration = 60;

type Col = { key: string; label: string };

export async function GET(req: NextRequest, context: { params: Promise<{ entity: string }> }) {
  try {
    const { entity } = await context.params;
    const user = await getCurrentUser();
    if (!user) throw new ApiError(401, "Your session has expired. Please sign in again.");
    if (user.mustChangePassword) throw new ApiError(403, "Please change your password first.");
    const sp = req.nextUrl.searchParams;
    const g = (k: string) => sp.get(k) || null;
    let columns: Col[] = [];
    let rows: Record<string, unknown>[] = [];
    /** additional sheets (Excel) / sections (CSV), e.g. the ticket categories of each event */
    const extraSheets: { name: string; columns: Col[]; rows: Record<string, unknown>[] }[] = [];

    switch (entity) {
      case "volunteers": {
        const data = await exportVolunteers(user, {
          q: g("q"), chapterId: g("chapter"), subChapterId: g("sub"), status: g("status"),
          designation: g("designation"), programId: UUID_RE.test(g("program") ?? "") ? g("program") : null,
          workAreaId: UUID_RE.test(g("work_area") ?? "") ? g("work_area") : null, onboarding: g("onboarding"), from: g("from"), to: g("to"),
          // Support area filter: volunteers who chose ANY of these options (?support_area=id1,id2)
          supportAreaIds: uuidListParam(g("support_area")),
          categoryIds: uuidListParam(g("category")),
          memberType: (MEMBER_TYPES as readonly string[]).includes(g("member_type") ?? "") ? g("member_type") : null,
          memberLevel: (MEMBER_LEVELS as readonly string[]).includes(g("member_level") ?? "") ? g("member_level") : null, hours: g("hours"), format: g("format"), country: g("country"), province: g("province"),
          incomplete: g("incomplete") === "1",
          rating: (RATING_FILTERS as readonly string[]).includes(g("rating") ?? "") ? g("rating") : null,
          eventId: UUID_RE.test(g("event") ?? "") ? g("event") : null,
        });
        // "Events" column: events in the user's scope, as "Annual Gala (2026-03-12), …" (re-importable)
        const eventNames = await eventNamesByVolunteer(user, data.map((r) => r.id));
        const dob = canViewDob(user);
        // star ratings are internal: never exported for Viewer / read-only users
        const ratings = canViewRatings(user);
        columns = [
          { key: "volunteer_code", label: "Volunteer ID" }, { key: "first_name", label: "First Name" }, { key: "last_name", label: "Last Name" },
          { key: "full_name", label: "Full Name" }, { key: "email", label: "Email" },
          { key: "phone_code", label: "Dialing Code" }, { key: "phone", label: "Phone Number" },
          { key: "country", label: "Country" }, { key: "city", label: "City" }, { key: "province", label: "Province" },
          { key: "chapter_name", label: "Affiliation" }, { key: "sub_chapter_name", label: "Chapter" },
          { key: "categories", label: "Categories" },
          { key: "support_area", label: "Support Areas" }, { key: "support_area_other", label: "Support Area (Other)" },
          { key: "profession", label: "Current Occupation or Area of Study" },
          { key: "skills", label: "Skills, Experience, or Areas of Expertise" },
          { key: "hours_per_week", label: "Hours per Week" }, { key: "volunteer_format", label: "Preferred Volunteer Format" },
          { key: "profile", label: "Profile" },
          { key: "designation", label: "Designation" }, { key: "leadership", label: "Management Position" },
          ...(dob ? [{ key: "date_of_birth", label: "Date of Birth" }, { key: "age", label: "Age" }] : []),
          { key: "start_date", label: "Volunteer Since" }, { key: "years", label: "Years Associated" }, { key: "status", label: "Status" },
          { key: "onboarding_status", label: "SOP / Onboarding" }, { key: "programs", label: "Programs" },
          { key: "program_areas", label: "Programs & work areas" },
          { key: "events", label: "Events" },
          ...(ratings
            ? [{ key: "rating", label: "Rating" }, { key: "average_rating", label: "Average rating" }, { key: "rating_count", label: "Number of ratings" }]
            : []),
          { key: "current_responsibilities", label: "Current Responsibilities" },
        ];
        rows = data.map((r) => ({
          ...r,
          events: eventNames.get(r.id) ?? null,
          age: dob ? ageFromDob(r.date_of_birth) : null,
          years: yearsSince(r.start_date),
          status: VOLUNTEER_STATUS_LABELS[r.status as VolunteerStatus] ?? r.status,
          onboarding_status: ONBOARDING_LABELS[r.onboarding_status as OnboardingStatus] ?? r.onboarding_status,
          // comma-separated names (re-importable through the "Categories" column)
          categories: r.categories.map((c) => c.name).join(", ") || null,
          // comma-separated names (re-importable through the "Support areas" column)
          support_area: r.support_areas.map((a) => a.name).join(", ") || null,
          support_area_other: r.support_areas.some((a) => a.is_other) ? r.support_area_other : null,
          hours_per_week: optionLabel(HOURS_PER_WEEK_LABELS, r.hours_per_week),
          volunteer_format: optionLabel(VOLUNTEER_FORMAT_LABELS, r.volunteer_format),
          profile: r.profile_incomplete ? "Incomplete" : "Complete",
          rating: ratings ? ratingText(r.current_rating) : undefined,
          average_rating: ratings && r.rating_count ? Number(Number(r.average_rating).toFixed(2)) : undefined,
          rating_count: ratings ? r.rating_count ?? 0 : undefined,
        }));
        break;
      }
      case "chapter-members": {
        // Board / Executive / Non-Executive members of the affiliations and chapters the user can see (contacts hidden
        // from viewers). ?chapter= limits to an affiliation and its chapters; ?level= to one level.
        const data = await listUnitMembers(user, {
          subChapterId: UUID_RE.test(g("sub") ?? "") ? g("sub") : null,
          withinAffiliationId: UUID_RE.test(g("chapter") ?? "") ? g("chapter") : null,
          level: (MEMBER_LEVELS as readonly string[]).includes(g("level") ?? "") ? g("level") : null,
          memberType: (MEMBER_TYPES as readonly string[]).includes(g("member_type") ?? "") ? g("member_type") : null,
          status: g("status") === "active" || g("status") === "former" ? g("status") : null,
        });
        const contacts = canViewContactDetails(user);
        columns = [
          { key: "level", label: "Level" }, { key: "chapter_name", label: "Affiliation" }, { key: "sub_chapter_name", label: "Chapter" },
          { key: "member_type", label: "Member type" }, { key: "position", label: "Position" },
          { key: "full_name", label: "Name" }, { key: "volunteer_code", label: "Volunteer ID" },
          ...(contacts ? [{ key: "email", label: "Email" }, { key: "phone", label: "Phone" }] : []),
          { key: "start_date", label: "Start" }, { key: "end_date", label: "End" }, { key: "status", label: "Status" },
        ];
        rows = data.map((m) => ({
          ...m,
          level: MEMBER_LEVEL_LABELS[m.level],
          member_type: MEMBER_TYPE_LABELS[m.member_type as MemberType] ?? m.member_type,
          status: MEMBER_STATUS_LABELS[m.status as MemberStatus] ?? m.status,
          phone: contacts && m.phone ? `${m.phone_code ?? ""} ${m.phone}`.trim() : null,
          email: contacts ? m.email : null,
          notes: undefined,
        }));
        break;
      }
      case "chapters": {
        const data = await listChapters(user, { includeInactive: sp.get("inactive") === "1" });
        columns = [
          { key: "name", label: "Affiliation" }, { key: "leads", label: "Affiliation Management" },
          { key: "sub_chapters", label: "Chapters" }, { key: "volunteers", label: "Active Volunteers" }, { key: "open_tasks", label: "Open Tasks" },
          { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "website", label: "Website" },
          { key: "established_year", label: "Established" }, { key: "active", label: "Active" },
        ];
        rows = data.map((r) => ({ ...r, active: r.is_active ? "Yes" : "No" }));
        break;
      }
      case "sub-chapters": {
        const q = (g("q") ?? "").toLowerCase();
        const data = (await listSubChapters(user, { includeInactive: sp.get("inactive") === "1", chapterId: g("chapter"), country: g("country"), region: g("region") }))
          .filter((r) => !q || [r.name, r.chapter_name, r.city, r.region, r.country].some((x) => (x ?? "").toLowerCase().includes(q)));
        columns = [
          { key: "chapter_name", label: "Affiliation" }, { key: "name", label: "Chapter" },
          { key: "country", label: "Country" }, { key: "city", label: "City" }, { key: "region", label: "Region" },
          { key: "whatsapp_group_link", label: "WhatsApp Group Link" },
          { key: "leads", label: "Management" }, { key: "volunteers", label: "Team (Active Volunteers)" }, { key: "events", label: "Events" },
          { key: "open_tasks", label: "Open Tasks" }, { key: "email", label: "Email" }, { key: "phone", label: "Phone" },
          { key: "established_year", label: "Year Started" }, { key: "active", label: "Active" },
        ];
        rows = data.map((r) => ({ ...r, active: r.is_active ? "Yes" : "No" }));
        break;
      }
      case "leadership": {
        const data = await listLeadership(user, { status: g("status"), roleId: g("role"), chapterId: g("chapter"), subChapterId: g("sub"), q: g("q") });
        columns = [
          { key: "volunteer_code", label: "Volunteer ID" }, { key: "volunteer_name", label: "Name" }, { key: "role_name", label: "Role" },
          { key: "chapter_name", label: "Affiliation" }, { key: "sub_chapter_name", label: "Chapter" },
          { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "start_date", label: "Start Date" },
          { key: "end_date", label: "End Date" }, { key: "status", label: "Status" }, { key: "notes", label: "Notes" },
          ...(canViewRatings(user) ? [{ key: "rating", label: "Rating" }] : []),
        ];
        rows = data.map((r) => ({
          ...r,
          phone: r.phone ? `${r.phone_code ?? ""} ${r.phone}`.trim() : null,
          rating: canViewRatings(user) ? ratingText(r.current_rating) : undefined,
          current_rating: undefined,
          average_rating: undefined,
          rating_count: undefined,
        }));
        break;
      }
      case "programs": {
        const wa = g("work_area");
        const dur = Number(g("duration"));
        const data = await listPrograms(user, {
          duration: (PROGRAM_DURATIONS as readonly number[]).includes(dur) ? dur : null,
          includeArchived: sp.get("archived") === "1" || UUID_RE.test(g("program") ?? ""),
          q: g("q"),
          status: g("status"),
          workAreaId: wa && UUID_RE.test(wa) ? wa : null,
          // one program only (the program's Team tab → "Export team")
          id: UUID_RE.test(g("program") ?? "") ? g("program")! : undefined,
        });
        const areas = await workAreasByProgram(data.map((p) => p.id));
        const plans = await planSummaries(data.map((p) => p.id));
        const teams = await listProgramTeams(user, data.map((p) => p.id));
        const contacts = canViewContactDetails(user);
        const notes = canViewAdminNotes(user);
        columns = [
          { key: "name", label: "Program" }, { key: "status", label: "Status" }, { key: "duration_months", label: "Duration (months)" },
          { key: "work_areas", label: "Work Areas" },
          { key: "units", label: "Linked Units" }, { key: "volunteers", label: "Active Volunteers" },
          { key: "areas_staffed", label: "Work Areas Staffed" }, { key: "open_tasks", label: "Open Tasks" },
          { key: "plan_activities", label: "Plan Activities" }, { key: "plan_completed", label: "Plan Activities Completed" },
          { key: "plan_overdue", label: "Plan Activities Overdue" }, { key: "plan_pct", label: "Plan % Complete" },
          { key: "start_date", label: "Start Date" }, { key: "end_date", label: "End Date" },
          // internal: never exported for Viewer / read-only users
          ...(notes ? [{ key: "admin_notes", label: "Admin Notes" }] : []),
        ];
        rows = data.map((r) => {
          const pl = plans.get(r.id);
          return {
            ...r,
            admin_notes: notes ? r.admin_notes : undefined,
            areas_staffed: r.total_areas ? `${r.staffed_areas} of ${r.total_areas}` : null,
            work_areas: (areas.get(r.id) ?? []).map((w) => w.name).join(", "),
            plan_activities: pl?.activities ?? 0,
            plan_completed: pl?.completed ?? 0,
            plan_overdue: pl?.overdue ?? 0,
            plan_pct: pl ? pl.pct : null,
          };
        });
        // "Team" sheet (Excel) / section (CSV): one row per volunteer per work area; empty work areas listed as Unassigned
        const team: Record<string, unknown>[] = [];
        for (const r of data) {
          for (const a of teams.get(r.id)?.areas ?? []) {
            if (!a.people.length && !a.hidden) team.push({ program: r.name, work_area: a.name, volunteer: "(Unassigned)" });
            for (const t of a.people) {
              team.push({
                program: r.name, work_area: a.name, volunteer: t.name, volunteer_code: t.code, area_lead: t.is_area_lead ? "Yes" : "No",
                main_charity: t.chapter_name, chapter: t.sub_chapter_name, email: contacts ? t.email : undefined,
                phone: contacts && t.phone ? `${t.phone_code ?? ""} ${t.phone}`.trim() : undefined, notes: t.notes,
              });
            }
            if (a.hidden) team.push({ program: r.name, work_area: a.name, volunteer: `+${a.hidden} outside your affiliations / chapters` });
          }
        }
        extraSheets.push({
          name: "Team",
          columns: [
            { key: "program", label: "Program" }, { key: "work_area", label: "Work Area" }, { key: "volunteer", label: "Volunteer" },
            { key: "volunteer_code", label: "Volunteer ID" }, { key: "area_lead", label: "Area Lead" },
            { key: "main_charity", label: "Affiliation" }, { key: "chapter", label: "Chapter" },
            ...(contacts ? [{ key: "email", label: "Email" }, { key: "phone", label: "Phone" }] : []),
            { key: "notes", label: "Notes" },
          ],
          rows: team,
        });
        break;
      }
      case "program-plan": {
        const pid = g("program");
        const data = await listActivities(user, { programId: pid && UUID_RE.test(pid) ? pid : undefined, limit: 2000 });
        columns = [
          { key: "program_name", label: "Program" }, { key: "program_duration_months", label: "Duration (months)" }, { key: "month_no", label: "Plan Month" }, { key: "month", label: "Month" },
          { key: "title", label: "Activity" }, { key: "work_area_name", label: "Work Area" }, { key: "target", label: "Target" },
          { key: "due_date", label: "Due Date" }, { key: "status", label: "Status" }, { key: "progress", label: "Progress %" },
          { key: "overdue", label: "Overdue" }, { key: "people", label: "Tagged People" }, { key: "teams", label: "Tagged Teams" },
          { key: "description", label: "Description" }, { key: "notes", label: "Notes" },
        ];
        const areasOf = (t: TagGroup) => (t.work_areas.length ? ` [${t.work_areas.map((w) => w.name).join(", ")}]` : "");
        rows = data.map((a) => ({
          ...a,
          month: monthLabel(a.month_start),
          status: PLAN_ACTIVITY_STATUS_LABELS[a.status as PlanActivityStatus] ?? a.status,
          overdue: a.is_overdue ? "Yes" : "No",
          people: a.tags.filter((t) => t.kind === "volunteer").map((t) => `${t.name} (${t.roles ?? t.unit})${areasOf(t)}`).join("; "),
          teams: a.tags.filter((t) => t.kind !== "volunteer").map((t) => `${t.unit}${areasOf(t)}`).join("; "),
          tags: undefined,
        }));
        break;
      }
      case "tasks": {
        const data = await exportTasks(user, {
          q: g("q"), chapterId: g("chapter"), subChapterId: g("sub"), assigneeId: g("assignee"),
          priority: g("priority"), status: g("status"), programId: g("program"), dueFrom: g("from"), dueTo: g("to"),
        });
        columns = [
          { key: "title", label: "Task" }, { key: "chapter_name", label: "Affiliation" },
          { key: "sub_chapter_name", label: "Chapter" }, { key: "program_name", label: "Program" }, { key: "assignees", label: "Assigned To" },
          { key: "priority", label: "Priority" }, { key: "status", label: "Status" }, { key: "overdue", label: "Overdue" },
          { key: "progress", label: "Progress %" }, { key: "start_date", label: "Start" }, { key: "due_date", label: "Due" },
          { key: "completed_at", label: "Completed" }, { key: "assigned_by_name", label: "Assigned By" }, { key: "description", label: "Description" },
        ];
        rows = data.map((r) => ({
          ...r,
          priority: TASK_PRIORITY_LABELS[r.priority as TaskPriority] ?? r.priority,
          status: TASK_STATUS_LABELS[r.status as TaskStatus] ?? r.status,
          overdue: r.is_overdue ? "Yes" : "No",
          completed_at: r.completed_at ? r.completed_at.slice(0, 10) : null,
        }));
        break;
      }
      case "age": {
        const level = (["chapter", "sub_chapter"].includes(sp.get("level") || "") ? sp.get("level") : "chapter") as AgeLevel;
        const data = await ageComparison(user, level, {
          chapterId: g("chapter"), subChapterId: g("sub"), status: g("status") ?? undefined, programId: g("program"),
        });
        const labels = data[0]?.summary.buckets.map((b) => b.label) ?? [];
        columns = [
          { key: "label", label: level === "chapter" ? "Affiliation" : "Chapter" },
          ...(level === "sub_chapter" ? [{ key: "parent", label: "Affiliation" }] : []),
          ...labels.flatMap((l) => [{ key: `n_${l}`, label: `${l} (count)` }, { key: `p_${l}`, label: `${l} (%)` }]),
          { key: "eligible", label: "Volunteers with age" }, { key: "outside", label: "Outside age groups" },
          { key: "missing", label: "Age not provided" }, { key: "total", label: "Total volunteers" },
        ];
        rows = data.map((r) => {
          const out: Record<string, unknown> = { label: r.label, parent: r.parent, eligible: r.summary.eligible, outside: r.summary.outside, missing: r.summary.missing, total: r.summary.total };
          for (const b of r.summary.buckets) {
            out[`n_${b.label}`] = b.count;
            out[`p_${b.label}`] = r.summary.eligible ? Math.round((b.count / r.summary.eligible) * 1000) / 10 : 0;
          }
          return out;
        });
        break;
      }
      case "events": {
        const data = await listEvents(user, { q: g("q"), chapterId: g("chapter"), subChapterId: g("sub"), from: g("from"), to: g("to") }, 20000);
        const notes = canViewAdminNotes(user);
        columns = [
          { key: "event_name", label: "Event Name" }, { key: "event_date", label: "Date" },
          { key: "chapter_name", label: "Affiliation" }, { key: "sub_chapter_name", label: "Chapter" },
          { key: "venue", label: "Venue" }, { key: "currency", label: "Currency" },
          { key: "celebrity_guests", label: "Celebrity Guests" }, { key: "venue_capacity", label: "Venue Capacity" },
          { key: "total_attended", label: "Total Attended" }, { key: "attendance_pct", label: "Attendance % of Capacity" },
          { key: "amount_pledged", label: "Amount Pledged" }, { key: "funds_collected", label: "Funds Collected" },
          { key: "funds_collected_as_of", label: "Funds Collected Till" }, { key: "collected_pct", label: "Collected % of Pledged" },
          { key: "ticket_categories_count", label: "Ticket Categories" }, { key: "ticket_prices", label: "Ticket Prices" },
          { key: "tickets_available", label: "Tickets Available (total)" }, { key: "tickets_sold", label: "Tickets Sold (total)" },
          { key: "ticket_revenue", label: "Amount Received from Tickets" },
          { key: "sponsors_count", label: "Sponsors" }, { key: "total_sponsorship", label: "Total sponsorship" },
          // internal: never exported for Viewer / read-only users
          ...(notes ? [{ key: "admin_notes", label: "Admin Notes" }] : []),
        ];
        rows = data.map((e) => ({
          ...e,
          attendance_pct: e.total_attended !== null && e.venue_capacity ? Math.round((e.total_attended / e.venue_capacity) * 1000) / 10 : null,
          collected_pct: e.funds_collected !== null && e.amount_pledged ? Math.round((e.funds_collected / e.amount_pledged) * 1000) / 10 : null,
          admin_notes: notes ? e.admin_notes : undefined,
        }));
        // Ticket categories of the exported events (the same events the user can see).
        const byId = new Map(data.map((e) => [e.id, e]));
        const cats = await ticketCategories(data.map((e) => e.id));
        extraSheets.push({
          name: "Ticket categories",
          columns: [
            { key: "event_name", label: "Event Name" }, { key: "event_date", label: "Date" }, { key: "sub_chapter_name", label: "Chapter" },
            { key: "currency", label: "Currency" }, { key: "name", label: "Ticket Category" }, { key: "price", label: "Price" },
            { key: "quantity_available", label: "Tickets Available" }, { key: "quantity_sold", label: "Tickets Sold" }, { key: "total", label: "Total (Price × Sold)" },
          ],
          rows: data.flatMap((e) =>
            cats.filter((c) => c.event_id === e.id).map((c) => ({ ...c, event_name: byId.get(c.event_id)!.event_name, event_date: e.event_date, sub_chapter_name: e.sub_chapter_name, currency: e.currency })),
          ),
        });
        // Sponsors of the exported events: Event, Category, Sponsor, Amount (in the event's currency)
        const sponsors = await eventSponsors(data.map((e) => e.id));
        extraSheets.push({
          name: "Sponsors",
          columns: [
            { key: "event_name", label: "Event" }, { key: "event_date", label: "Date" }, { key: "sub_chapter_name", label: "Chapter" },
            { key: "category", label: "Category" }, { key: "sponsor_name", label: "Sponsor" }, { key: "currency", label: "Currency" }, { key: "amount", label: "Amount" },
          ],
          rows: data.flatMap((e) =>
            sponsors
              .filter((x) => x.event_id === e.id)
              .map((x) => ({ event_name: e.event_name, event_date: e.event_date, sub_chapter_name: e.sub_chapter_name, category: x.category, sponsor_name: x.sponsor_name, currency: e.currency, amount: x.amount })),
          ),
        });
        break;
      }
      default:
        throw notFound("Export");
    }
    // API names stay unchanged; file names and audit text use the on-screen names.
    const label = entity === "leadership" ? "management" : entity === "chapters" ? "affiliations" : entity === "sub-chapters" ? "chapters" : entity;
    await audit(user, { action: "export", entityType: entity, summary: `Exported ${rows.length} ${label.replace(/-/g, " ")} record(s)` });
    return NextResponse.json({ columns, rows, extraSheets, fileName: `ihhn-${label}-${new Date().toISOString().slice(0, 10)}`, sheetName: label });
  } catch (err) {
    return errorResponse(err);
  }
}
