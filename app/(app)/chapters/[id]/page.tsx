import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getChapter, getUnitOptions, listSubChapters } from "@/lib/data/units";
import { listLeadership } from "@/lib/data/leadership";
import { EditLink } from "@/components/client/edit-link";
import { listVolunteers } from "@/lib/data/volunteers";
import { listTasks } from "@/lib/data/tasks";
import { listAssociations, programOptions } from "@/lib/data/programs";
import { listActivities } from "@/lib/data/program-plans";
import { ActivityTable } from "@/components/plan-views";
import { ageComparison, getDashboard, recentActivity } from "@/lib/data/analytics";
import { canManageChapter, canManageReference, canManageUnit, canViewRatings } from "@/lib/permissions";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, Card, DetailList, EmptyState, LinkButton, PageHeader, StatCard, Tabs, ViewToggle } from "@/components/ui";
import { ChapterActions, SubChapterGrid, SubChapterList } from "@/components/unit-views";
import { ActivityList, AssociationTable, LeadershipTable, TaskTable, VolunteerTable } from "@/components/tables";
import { AgeChart } from "@/components/age-chart";
import { BarList } from "@/components/charts";
import { LinkProgramButton } from "@/components/forms/program-forms";
import { ActionButton } from "@/components/client/action-button";
import { listUnitMembers, memberCountsLine } from "@/lib/data/unit-members";
import { MembersTab } from "@/components/member-views";
import { canViewContactDetails } from "@/lib/permissions";

const TABS = ["overview", "members", "sub-chapters", "management", "volunteers", "programs", "tasks", "age", "activity"] as const;

export default async function ChapterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; view?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const chapter = await getChapter(user, id);
  if (!chapter) notFound();
  // Old tab names keep working: "leadership" is now Management; the old "board" tab is part of Members.
  const requested = sp.tab === "leadership" ? "management" : sp.tab === "board" ? "members" : sp.tab;
  const tab = (TABS as readonly string[]).includes(requested ?? "") ? (requested as (typeof TABS)[number]) : "overview";
  const manageChapter = canManageChapter(user, id);
  const manageAny = canManageUnit(user, id, null);
  const admin = canManageReference(user);
  const dash = await getDashboard(user, { chapterId: id });
  const subs = await listSubChapters(user, { chapterId: id, includeInactive: true });
  const href = (t: string) => `/chapters/${id}${t === "overview" ? "" : `?tab=${t}`}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Affiliations", href: "/chapters" }, { label: chapter.name }]}
        title={
          <span className="flex items-center gap-2">
            {chapter.name} {!chapter.is_active && <Badge>Inactive</Badge>}
          </span>
        }
        description="Affiliation"
        actions={
          <>
            {admin && chapter.is_active && (
              <ActionButton
                url={`/api/chapters/${id}`}
                body={{ is_active: !chapter.is_active }}
                label={chapter.is_active ? "Deactivate" : "Reactivate"}
                success={chapter.is_active ? "Affiliation deactivated" : "Affiliation reactivated"}
                confirm={chapter.is_active ? { title: `Deactivate ${chapter.name}?`, message: "Its records and history are kept. All chapters must be deactivated first.", confirmLabel: "Deactivate", danger: true } : undefined}
              />
            )}
            <ChapterActions user={user} c={chapter} view={false} redirectTo="/chapters" />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Chapters" value={dash.kpis.subChapters} href={href("sub-chapters")} />
        <StatCard label="Volunteers" value={dash.kpis.volunteers} hint={`${dash.kpis.active} active · ${dash.kpis.inactive} inactive`} href={href("volunteers")} />
        <StatCard label="Leads" value={dash.kpis.chapterLeads + dash.kpis.subChapterLeads} hint={`${dash.kpis.chapterLeads} affiliation · ${dash.kpis.subChapterLeads} chapter`} href={href("management")} />
        <StatCard label="Open tasks" value={dash.kpis.openTasks} hint={`${dash.kpis.overdueTasks} overdue`} tone={dash.kpis.overdueTasks ? "warn" : "default"} href={href("tasks")} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: href("overview") },
          {
            key: "members",
            label: "Members",
            href: href("members"),
            detail: memberCountsLine({ board: chapter.board_members, executive: chapter.executive_members, non_executive: chapter.non_executive_members }),
          },
          { key: "sub-chapters", label: "Chapters", href: href("sub-chapters"), count: subs.length },
          { key: "management", label: "Management", href: href("management") },
          { key: "volunteers", label: "Volunteers", href: href("volunteers"), count: dash.kpis.volunteers },
          { key: "programs", label: "Programs", href: href("programs") },
          { key: "tasks", label: "Tasks", href: href("tasks"), count: dash.kpis.openTasks },
          { key: "age", label: "Age analytics", href: href("age") },
          { key: "activity", label: "Activity", href: href("activity") },
        ]}
      />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Affiliation information" className="lg:col-span-2">
            <DetailList
              items={[
                { label: "Affiliation management", value: chapter.leads ?? "Not assigned" },
                { label: "Email", value: chapter.email ? <a className="text-brand-700 hover:underline" href={`mailto:${chapter.email}`}>{chapter.email}</a> : "—" },
                { label: "Phone", value: chapter.phone ?? "—" },
                { label: "Website / social", value: chapter.website ?? "—" },
                { label: "Established", value: chapter.established_year ?? "—" },
                { label: "Programs supported", value: dash.kpis.programs },
                { label: "Description", value: chapter.description ?? "—" },
              ]}
            />
          </Card>
          <Card title="Age distribution"><AgeChart summary={dash.age} compact /></Card>
          <Card title="Volunteers per chapter" className="lg:col-span-2">
            <BarList data={subs.filter((s) => s.is_active).map((s) => ({ label: s.name, value: s.volunteers }))} emptyText="No chapters yet" />
          </Card>
          <Card title="Recent activity"><ActivityList items={dash.recent} /></Card>
        </div>
      )}

      {tab === "members" && (
        <MembersTab
          unit={{ level: "affiliation", id, name: chapter.name }}
          rows={await listUnitMembers(user, { affiliationId: id })}
          manage={manageChapter}
          contacts={canViewContactDetails(user)}
          note={<>These are members of the whole affiliation; each chapter&apos;s own members are on its Members tab (Chapters tab).{!manageChapter && " Only administrators and the Affiliation Lead can change them."}</>}
        />
      )}

      {tab === "sub-chapters" && <SubChaptersTab chapterId={id} subs={subs} canAdd={manageChapter} chapterName={chapter.name} view={sp.view === "list" ? "list" : "grid"} />}

      {tab === "management" && <ManagementTab chapterId={id} />}

      {tab === "volunteers" && <VolunteersTab chapterId={id} canAdd={manageAny || subs.some((s) => canManageUnit(user, id, s.id))} />}

      {tab === "programs" && <ProgramsTab chapterId={id} canLink={manageAny} />}

      {tab === "tasks" && <TasksTab chapterId={id} canAdd={manageAny || subs.some((s) => canManageUnit(user, id, s.id))} />}

      {tab === "age" && <AgeTab chapterId={id} overall={dash.age} />}

      {tab === "activity" && (
        <Card title="Activity history">
          <ActivityList items={await recentActivity(user, { chapterId: id, limit: 100 })} />
        </Card>
      )}
    </>
  );

  // ---- tab sections (closures keep access to `user`)
  async function SubChaptersTab({ chapterId, subs, canAdd, chapterName, view }: { chapterId: string; subs: Awaited<ReturnType<typeof listSubChapters>>; canAdd: boolean; chapterName: string; view: "grid" | "list" }) {
    const Subs = view === "list" ? SubChapterList : SubChapterGrid;
    return (
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <ViewToggle view={view} gridHref={href("sub-chapters")} listHref={`/chapters/${chapterId}?tab=sub-chapters&view=list`} />
          {canAdd && <EditLink href={`/sub-chapters/new?chapter=${chapterId}`} create label={`Add chapter to ${chapterName}`} size="md" />}
        </div>
        <Subs user={user} rows={subs} showParent={false} />
      </div>
    );
  }

  async function ManagementTab({ chapterId }: { chapterId: string }) {
    const rows = await listLeadership(user, { chapterId });
    const units = await getUnitOptions(user, "write");
    const canAssign = units.chapters.some((c) => c.id === chapterId);
    return (
      <Card
        title="Management – current and past"
        actions={canAssign && <EditLink href={`/management/new?chapter=${chapterId}`} create label="Assign management role" />}
      >
        <LeadershipTable showRating={canViewRatings(user)} rows={rows} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} />
      </Card>
    );
  }

  async function VolunteersTab({ chapterId, canAdd }: { chapterId: string; canAdd: boolean }) {
    const data = await listVolunteers(user, { chapterId }, { pageSize: 100, sort: "chapter" });
    return (
      <Card
        title={`Volunteers (${data.total})`}
        actions={
          <div className="flex gap-2">
            <LinkButton href={`/volunteers?chapter=${chapterId}`} variant="secondary">Open in directory</LinkButton>
            {canAdd && <LinkButton href={`/volunteers/new?chapter=${chapterId}`}>Add volunteer</LinkButton>}
          </div>
        }
      >
        <VolunteerTable showRating={canViewRatings(user)} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} />
        {data.total > data.rows.length && <p className="mt-2 text-sm text-slate-500">Showing the first {data.rows.length}. <Link className="text-brand-700 underline" href={`/volunteers?chapter=${chapterId}`}>See all</Link></p>}
      </Card>
    );
  }

  async function ProgramsTab({ chapterId, canLink }: { chapterId: string; canLink: boolean }) {
    const rows = await listAssociations(user, { chapterId });
    const programs = await programOptions();
    const activities = await listActivities(user, { chapterId });
    const open = activities.filter((a) => a.status === "not_started" || a.status === "in_progress");
    return (
      <div className="space-y-6">
        <Card title="Programs supported" actions={canLink && <LinkProgramButton programs={programs} fixed={{ chapterId, subChapterId: null }} />}>
          <p className="mb-3 text-xs text-slate-500">Links at affiliation level apply to the whole affiliation; chapter links are listed with their chapter.</p>
          <AssociationTable rows={rows} manageable={(a) => canManageUnit(user, a.chapter_id, a.sub_chapter_id)} />
        </Card>
        <Card title={`Program activities tagged to this affiliation (${open.length} open${activities.some((a) => a.is_overdue) ? `, ${activities.filter((a) => a.is_overdue).length} overdue` : ""})`}>
          <p className="mb-3 text-xs text-slate-500">Program plan activities tagged to the whole affiliation, one of its chapters, or its volunteers.</p>
          <ActivityTable rows={activities} empty="No program plan activities are tagged to this affiliation yet." />
        </Card>
      </div>
    );
  }

  async function TasksTab({ chapterId, canAdd }: { chapterId: string; canAdd: boolean }) {
    const data = await listTasks(user, { chapterId }, { pageSize: 100 });
    return (
      <Card
        title={`Tasks & activities (${data.total})`}
        actions={
          <div className="flex gap-2">
            <LinkButton href={`/tasks?chapter=${chapterId}`} variant="secondary">Open in tasks</LinkButton>
            {canAdd && <LinkButton href={`/tasks/new?chapter=${chapterId}`}>New task</LinkButton>}
          </div>
        }
      >
        <TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} />
      </Card>
    );
  }

  async function AgeTab({ chapterId, overall }: { chapterId: string; overall: typeof dash.age }) {
    const rows = await ageComparison(user, "sub_chapter", { chapterId });
    return (
      <div className="space-y-6">
        <Card title="Whole affiliation"><AgeChart summary={overall} /></Card>
        {rows.length === 0 ? (
          <EmptyState title="No chapter volunteers yet" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {rows.map((r) => (
              <Card key={r.key} title={r.label}>
                <AgeChart summary={r.summary} compact />
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }
}
