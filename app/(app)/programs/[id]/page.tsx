import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProgram, listAssociations } from "@/lib/data/programs";
import { getUnitOptions } from "@/lib/data/units";
import { listVolunteers } from "@/lib/data/volunteers";
import { listTasks } from "@/lib/data/tasks";
import { recentActivity } from "@/lib/data/analytics";
import { canManageReference, canManageUnit, canWrite } from "@/lib/permissions";
import { formatDate } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { Badge, Card, DetailList, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { ActivityList, AssociationTable, TaskTable, VolunteerTable } from "@/components/tables";
import { LinkProgramButton } from "@/components/forms/program-forms";
import { EditLink } from "@/components/client/edit-link";
import { ActionButton, DeleteButton } from "@/components/client/action-button";

export default async function ProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  assertUuid(id);
  const user = await requireUser();
  const p = await getProgram(user, id);
  if (!p) notFound();
  const admin = canManageReference(user);
  const links = await listAssociations(user, { programId: id });
  const volunteers = await listVolunteers(user, { programId: id }, { pageSize: 100 });
  const tasks = await listTasks(user, { programId: id }, { pageSize: 50 });
  const history = await recentActivity(user, { entityType: "program", entityId: id, limit: 50 });
  const writeUnits = canWrite(user) && !p.is_archived ? await getUnitOptions(user, "write") : null;
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Programs", href: "/programs" }, { label: p.name }]}
        title={<span className="flex items-center gap-2">{p.name} {p.is_archived && <Badge>Archived</Badge>}</span>}
        description={<StatusBadge status={p.status} />}
        actions={
          <>
            {writeUnits && writeUnits.chapters.length > 0 && <LinkProgramButton programId={id} units={writeUnits} />}
            {admin && <EditLink href={`/programs/${id}/edit`} label="Edit program" size="md" />}
            {admin && (
              <ActionButton
                url={`/api/programs/${id}`}
                body={{ is_archived: !p.is_archived }}
                label={p.is_archived ? "Restore" : "Archive"}
                success={p.is_archived ? "Program restored" : "Program archived"}
                confirm={p.is_archived ? undefined : { title: `Archive ${p.name}?`, message: "Archived programs are hidden from forms. Links, volunteers and history are kept.", confirmLabel: "Archive", danger: true }}
              />
            )}
            {admin && (
              <DeleteButton
                url={`/api/programs/${id}`}
                what="program"
                name={p.name}
                size="md"
                redirectTo="/programs"
                deactivate={p.is_archived ? undefined : { url: `/api/programs/${id}`, body: { is_archived: true }, label: "Archive instead", success: "Program archived" }}
              />
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Linked units" value={p.units} />
        <StatCard label="Active volunteers" value={p.volunteers} />
        <StatCard label="Open tasks" value={p.open_tasks} />
        <StatCard label="Period" value={<span className="text-base">{p.start_date ? `${formatDate(p.start_date)} – ${p.end_date ? formatDate(p.end_date) : "ongoing"}` : "—"}</span>} />
      </div>
      <div className="space-y-6">
        <Card title="Details">
          <DetailList
            items={[
              { label: "Coordinator", value: p.coordinator_name ?? "—" },
              { label: "Status", value: <StatusBadge status={p.status} /> },
              { label: "Description", value: p.description ?? "—" },
              { label: "Notes", value: p.notes ?? "—" },
            ]}
          />
        </Card>
        <Card title="Participating chapters & sub-chapters">
          <AssociationTable rows={links} showProgram={false} manageable={(a) => canManageUnit(user, a.chapter_id, a.sub_chapter_id)} />
        </Card>
        <Card title={`Volunteers supporting this program (${volunteers.total})`}>
          <VolunteerTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={volunteers.rows} empty="No volunteers linked. Add the program on a volunteer's profile." />
        </Card>
        <Card title="Related tasks">
          <TaskTable manageable={(r) => canManageUnit(user, r.chapter_id, r.sub_chapter_id)} rows={tasks.rows} />
        </Card>
        <Card title="Assignment history">
          <ActivityList items={history} />
        </Card>
      </div>
    </>
  );
}
