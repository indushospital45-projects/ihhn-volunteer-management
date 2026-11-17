import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ApiError, errorResponse, notFound } from "@/lib/api";
import { canViewDob } from "@/lib/permissions";
import { exportVolunteers } from "@/lib/data/volunteers";
import { exportTasks } from "@/lib/data/tasks";
import { listChapters, listSubChapters } from "@/lib/data/units";
import { listLeadership } from "@/lib/data/leadership";
import { listPrograms } from "@/lib/data/programs";
import { ageComparison, type AgeLevel } from "@/lib/data/analytics";
import { audit } from "@/lib/audit";
import { ONBOARDING_LABELS, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS, VOLUNTEER_STATUS_LABELS, type OnboardingStatus, type TaskPriority, type TaskStatus, type VolunteerStatus } from "@/lib/constants";
import { ageFromDob, yearsSince } from "@/lib/format";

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

    switch (entity) {
      case "volunteers": {
        const data = await exportVolunteers(user, {
          q: g("q"), chapterId: g("chapter"), subChapterId: g("sub"), status: g("status"),
          designation: g("designation"), programId: g("program"), onboarding: g("onboarding"), from: g("from"), to: g("to"),
        });
        const dob = canViewDob(user);
        columns = [
          { key: "volunteer_code", label: "Volunteer ID" }, { key: "full_name", label: "Full Name" }, { key: "email", label: "Email" },
          { key: "phone_code", label: "Dialing Code" }, { key: "phone", label: "Phone" },
          { key: "chapter_name", label: "Main Chapter" }, { key: "sub_chapter_name", label: "Sub-Chapter" }, { key: "city", label: "City" },
          { key: "designation", label: "Designation" }, { key: "leadership", label: "Leadership Position" }, { key: "profession", label: "Profession" },
          ...(dob ? [{ key: "date_of_birth", label: "Date of Birth" }, { key: "age", label: "Age" }] : []),
          { key: "start_date", label: "Volunteer Since" }, { key: "years", label: "Years Associated" }, { key: "status", label: "Status" },
          { key: "onboarding_status", label: "SOP / Onboarding" }, { key: "programs", label: "Programs" }, { key: "skills", label: "Skills" },
          { key: "current_responsibilities", label: "Current Responsibilities" },
        ];
        rows = data.map((r) => ({
          ...r,
          age: dob ? ageFromDob(r.date_of_birth) : null,
          years: yearsSince(r.start_date),
          status: VOLUNTEER_STATUS_LABELS[r.status as VolunteerStatus] ?? r.status,
          onboarding_status: ONBOARDING_LABELS[r.onboarding_status as OnboardingStatus] ?? r.onboarding_status,
        }));
        break;
      }
      case "chapters": {
        const data = await listChapters(user, { includeInactive: sp.get("inactive") === "1" });
        columns = [
          { key: "name", label: "Main Chapter" }, { key: "leads", label: "Chapter Leadership" },
          { key: "sub_chapters", label: "Sub-Chapters" }, { key: "volunteers", label: "Active Volunteers" }, { key: "open_tasks", label: "Open Tasks" },
          { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "website", label: "Website" },
          { key: "established_year", label: "Established" }, { key: "active", label: "Active" },
        ];
        rows = data.map((r) => ({ ...r, active: r.is_active ? "Yes" : "No" }));
        break;
      }
      case "sub-chapters": {
        const data = await listSubChapters(user, { includeInactive: sp.get("inactive") === "1", chapterId: g("chapter") });
        columns = [
          { key: "chapter_name", label: "Main Chapter" }, { key: "name", label: "Sub-Chapter" },
          { key: "city", label: "City" }, { key: "leads", label: "Leadership" }, { key: "volunteers", label: "Active Volunteers" },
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
          { key: "chapter_name", label: "Main Chapter" }, { key: "sub_chapter_name", label: "Sub-Chapter" },
          { key: "email", label: "Email" }, { key: "phone", label: "Phone" }, { key: "start_date", label: "Start Date" },
          { key: "end_date", label: "End Date" }, { key: "status", label: "Status" }, { key: "notes", label: "Notes" },
        ];
        rows = data.map((r) => ({ ...r, phone: r.phone ? `${r.phone_code ?? ""} ${r.phone}`.trim() : null }));
        break;
      }
      case "programs": {
        const data = await listPrograms(user, { includeArchived: sp.get("archived") === "1" });
        columns = [
          { key: "name", label: "Program" }, { key: "status", label: "Status" }, { key: "coordinator_name", label: "Coordinator" },
          { key: "units", label: "Linked Units" }, { key: "volunteers", label: "Active Volunteers" }, { key: "open_tasks", label: "Open Tasks" },
          { key: "start_date", label: "Start Date" }, { key: "end_date", label: "End Date" }, { key: "description", label: "Description" },
        ];
        rows = data.map((r) => ({ ...r }));
        break;
      }
      case "tasks": {
        const data = await exportTasks(user, {
          q: g("q"), chapterId: g("chapter"), subChapterId: g("sub"), assigneeId: g("assignee"),
          priority: g("priority"), status: g("status"), programId: g("program"), dueFrom: g("from"), dueTo: g("to"),
        });
        columns = [
          { key: "title", label: "Task" }, { key: "chapter_name", label: "Main Chapter" },
          { key: "sub_chapter_name", label: "Sub-Chapter" }, { key: "program_name", label: "Program" }, { key: "assignees", label: "Assigned To" },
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
          { key: "label", label: level === "chapter" ? "Main Chapter" : "Sub-Chapter" },
          ...(level === "sub_chapter" ? [{ key: "parent", label: "Main Chapter" }] : []),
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
      default:
        throw notFound("Export");
    }
    await audit(user, { action: "export", entityType: entity, summary: `Exported ${rows.length} ${entity} record(s)` });
    return NextResponse.json({ columns, rows, fileName: `ihhn-${entity}-${new Date().toISOString().slice(0, 10)}` });
  } catch (err) {
    return errorResponse(err);
  }
}
