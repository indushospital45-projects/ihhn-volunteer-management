import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getChapter, getUnitOptions, listSubChapters } from "@/lib/data/units";
import { listLeadership, listRoles } from "@/lib/data/leadership";
import { listBoardMembers } from "@/lib/data/board";
import { BoardGrid } from "@/components/board-views";
import { EditLink } from "@/components/client/edit-link";
import { listVolunteers, volunteerOptions } from "@/lib/data/volunteers";
import { listTasks } from "@/lib/data/tasks";
import { listAssociations, programOptions } from "@/lib/data/programs";
import { ageComparison, getDashboard, recentActivity } from "@/lib/data/analytics";
import { canManageChapter, canManageReference, canManageUnit } from "@/lib/permissions";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, Card, DetailList, EmptyState, LinkButton, PageHeader, StatCard, Tabs, ViewToggle } from "@/components/ui";
import { ChapterActions, SubChapterGrid, SubChapterList } from "@/components/unit-views";
import { ActivityList, AssociationTable, LeadershipTable, TaskTable, VolunteerTable } from "@/components/tables";
import { AgeChart } from "@/components/age-chart";
import { BarList } from "@/components/charts";
import { AssignLeaderButton } from "@/components/forms/leadership-forms";
import { LinkProgramButton } from "@/components/forms/program-forms";
import { ActionButton } from "@/components/client/action-button";

const TABS = ["overview", "board", "sub-chapters", "leadership", "volunteers", "programs", "tasks", "age", "activity"] as const;

export default async function ChapterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; view?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  const chapter = await getChapter(user, id);
  if (!chapter) notFound();
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as (typeof TABS)[number]) : "overview";
  const manageChapter = canManageChapter(user, id);
  const manageAny = canManageUnit(user, id, null);
  const admin = canManageReference(user);
  const dash = await getDashboard(user, { chapterId: id });
  const subs = await listSubChapters(user, { chapterId: id, includeInactive: true });
  const board = await listBoardMembers(user, id);
  const href = (t: string) => `/chapters/${id}${t === "overview" ? "" : `?tab=${t}`}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Chapters", href: "/chapters" }, { label: chapter.name }]}
        title={
          <span className="flex items-center gap-2">
            {chapter.name} {!chapter.is_active && <Badge>Inactive</Badge>}
          </span>
        }
        description="Main chapter"
        actions={
          <>
            {admin && chapter.is_active && (
              <ActionButton
                url={`/api/chapters/${id}`}
                body={{ is_active: !chapter.is_active }}
                label={chapter.is_active ? "Deactivate" : "Reactivate"}
                success={chapter.is_active ? "Chapter deactivated" : "Chapter reactivated"}
                confirm={chapter.is_active ? { title: `Deactivate ${chapter.name}?`, message: "Its records and history are kept. All sub-chapters must be deactivated first.", confirmLabel: "Deactivate", danger: true } : undefined}
              />
            )}
            <ChapterActions user={user} c={chapter} view={false} redirectTo="/chapters" />
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Sub-chapters" value={dash.kpis.subChapters} href={href("sub-chapters")} />
        <StatCard label="Volunteers" value={dash.kpis.volunteers} hint={`${dash.kpis.active} active · ${dash.kpis.inactive} inactive`} href={href("volunteers")} />
        <StatCard label="Leads" value={dash.kpis.chapterLeads + dash.kpis.subChapterLeads} hint={`${dash.kpis.chapterLeads} chapter · ${dash.kpis.subChapterLeads} sub-chapter`} href={href("leadership")} />
        <StatCard label="Open tasks" value={dash.kpis.openTasks} hint={`${dash.kpis.overdueTasks} overdue`} tone={dash.kpis.overdueTasks ? "warn" : "default"} href={href("tasks")} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "overview", label: "Overview", href: href("overview") },
          { key: "board", label: "Board Members", href: href("board"), count: board.filter((m) => m.status === "active").length },
          { key: "sub-chapters", label: "Sub-chapters", href: href("sub-chapters"), count: subs.length },
          { key: "leadership", label: "Leadership", href: href("leadership") },
          { key: "volunteers", label: "Volunteers", href: href("volunteers"), count: dash.kpis.volunteers },
          { key: "programs", label: "Programs", href: href("programs") },
          { key: "tasks", label: "Tasks", href: href("tasks"), count: dash.kpis.openTasks },
          { key: "age", label: "Age analytics", href: href("age") },
          { key: "activity", label: "Activity", href: href("activity") },
        ]}
      />

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Chapter information" className="lg:col-span-2">
            <DetailList
              items={[
                { label: "Chapter leadership", value: chapter.leads ?? "Not assigned" },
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
          <Card title="Volunteers per sub-chapter" className="lg:col-span-2">
            <BarList data={subs.filter((s) => s.is_active).map((s) => ({ label: s.name, value: s.volunteers }))} emptyText="No sub-chapters yet" />
          </Card>
          <Card title="Recent activity"><ActivityList items={dash.recent} /></Card>
        </div>
      )}

      {tab === "board" && (
        <div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">The board of directors / trustees of {chapter.name}. Open a card for the full profile.</p>
            {manageChapter && <EditLink href={`/board-members/new?chapter=${id}`} create label="Add board member" size="md" />}
          </div>
          <BoardGrid rows={board} canManage={manageChapter} />
        </div>
      )}

      {tab === "sub-chapters" && <SubChaptersTab chapterId={id} subs={subs} canAdd={manageChapter} chapterName={chapter.name} view={sp.view === "list" ? "list" : "grid"} />}

      {tab === "leadership" && (
        <LeadershipTab userId={user.id} chapterId={id} />
      )}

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
          {canAdd && <EditLink href={`/sub-chapters/new?chapter=${chapterId}`} create label={`Add sub-chapter to ${chapterName}`} size="md" />}
        </div>
        <Subs user={user} rows={subs} showParent={false} />
      </div>
    );
  }

  async function LeadershipTab({ chapterId }: { userId: string; chapterId: string }) {
    const rows = await listLeadership(user, { chapterId });
    const roles = await listRoles();
    const units = await getUnitOptions(user, "write");
    const vols = await volunteerOptions(user, { chapterId });
    const chapterUnits = { chapters: units.chapters.filter((c) => c.id === chapterId), subChapters: units.subChapters.filter((s) => s.chapter_id === chapterId) };
    return (
      <Card
        title="Leadership – current and past"
        actions={chapterUnits.chapters.length > 0 && <AssignLeaderButton roles={roles} volunteers={vols} units={chapterUnits} />}
      >
        <LeadershipTable rows={rows} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} />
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
        <VolunteerTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={data.rows} />
        {data.total > data.rows.length && <p className="mt-2 text-sm text-slate-500">Showing the first {data.rows.length}. <Link className="text-brand-700 underline" href={`/volunteers?chapter=${chapterId}`}>See all</Link></p>}
      </Card>
    );
  }

  async function ProgramsTab({ chapterId, canLink }: { chapterId: string; canLink: boolean }) {
    const rows = await listAssociations(user, { chapterId });
    const programs = await programOptions();
    return (
      <Card title="Programs supported" actions={canLink && <LinkProgramButton programs={programs} fixed={{ chapterId, subChapterId: null }} />}>
        <p className="mb-3 text-xs text-slate-500">Links at main-chapter level apply to the whole chapter; sub-chapter links are listed with their sub-chapter.</p>
        <AssociationTable rows={rows} manageable={(a) => canManageUnit(user, a.chapter_id, a.sub_chapter_id)} />
      </Card>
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
        <Card title="Whole chapter"><AgeChart summary={overall} /></Card>
        {rows.length === 0 ? (
          <EmptyState title="No sub-chapter volunteers yet" />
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
