import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getVolunteer } from "@/lib/data/volunteers";
import { listLeadership } from "@/lib/data/leadership";
import { listTasks } from "@/lib/data/tasks";
import { recentActivity } from "@/lib/data/analytics";
import { canManageUnit, canViewDob } from "@/lib/permissions";
import { ONBOARDING_LABELS, type OnboardingStatus } from "@/lib/constants";
import { ageFromDob, formatDate, formatDateTime, phoneDisplay, yearsSince } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Card, DetailList, LinkButton, PageHeader, StatusBadge } from "@/components/ui";
import { ActivityList, LeadershipTable, TaskTable, VolunteerDeleteButton } from "@/components/tables";
import { ActionButton } from "@/components/client/action-button";

export default async function VolunteerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  const v = await getVolunteer(user, id);
  if (!v) notFound();
  const manage = canManageUnit(user, v.chapter_id, v.sub_chapter_id);
  const leadership = await listLeadership(user, { volunteerId: id });
  const tasks = await listTasks(user, { assigneeId: id }, { pageSize: 50 });
  const activity = await recentActivity(user, { entityType: "volunteer", entityId: id, limit: 30 });
  const age = ageFromDob(v.date_of_birth);
  const years = yearsSince(v.start_date);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Volunteers", href: "/volunteers" }, { label: v.full_name }]}
        title={v.full_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{v.volunteer_code}</span>
            <StatusBadge status={v.status} />
            {v.leadership && <span className="text-accent-600">{v.leadership}</span>}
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
                    message: "The volunteer is kept for history but removed from open tasks. Active leadership roles must be ended first.",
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
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Contact" className="lg:col-span-1">
          <DetailList
            items={[
              { label: "Email", value: v.email ? <a href={`mailto:${v.email}`} className="text-brand-700 hover:underline">{v.email}</a> : "—" },
              { label: "Phone / WhatsApp", value: phoneDisplay(v.phone_code, v.phone) },
              { label: "City", value: v.city ?? "—" },
              ...(canViewDob(user) ? [{ label: "Date of birth", value: v.date_of_birth ? `${formatDate(v.date_of_birth)} (age ${age})` : "—" }] : []),
            ]}
          />
        </Card>
        <Card title="Chapter affiliation & role" className="lg:col-span-2">
          <DetailList
            items={[
              { label: "Main chapter", value: <Link href={`/chapters/${v.chapter_id}`} className="text-brand-700 hover:underline">{v.chapter_name}</Link> },
              { label: "Sub-chapter", value: v.sub_chapter_id ? <Link href={`/sub-chapters/${v.sub_chapter_id}`} className="text-brand-700 hover:underline">{v.sub_chapter_name}</Link> : "Main chapter level" },
              { label: "Designation", value: v.designation ?? "—" },
              { label: "Profession", value: v.profession ?? "—" },
              { label: "Volunteer since", value: v.start_date ? `${formatDate(v.start_date)} (${years} yr${years === 1 ? "" : "s"})` : "—" },
              { label: "SOP / onboarding", value: ONBOARDING_LABELS[v.onboarding_status as OnboardingStatus] ?? v.onboarding_status },
              { label: "Programs supported", value: v.programs ?? "—" },
              { label: "Skills & expertise", value: v.skills ?? "—" },
              { label: "Current responsibilities", value: v.current_responsibilities ?? "—" },
              ...(v.notes ? [{ label: "Administrative notes", value: <span className="whitespace-pre-wrap">{v.notes}</span> }] : []),
            ]}
          />
          <p className="mt-4 text-xs text-slate-400">Created {formatDateTime(v.created_at)} · Last updated {formatDateTime(v.updated_at)}</p>
        </Card>
      </div>
      <div className="mt-6 space-y-6">
        <Card title="Leadership assignments">
          <LeadershipTable rows={leadership} manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} empty="No leadership positions." />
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
}
