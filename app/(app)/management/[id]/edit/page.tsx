import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listLeadership } from "@/lib/data/leadership";
import { canManageUnit } from "@/lib/permissions";
import { safeReturnTo } from "@/lib/format";
import { assertUuid } from "@/lib/page-helpers";
import { DetailList, PageHeader, StatusBadge } from "@/components/ui";
import { EditManagementForm } from "@/components/forms/leadership-forms";

export const metadata = { title: "Edit management role" };

export default async function EditManagementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  assertUuid(id);
  const user = await requireUser();
  // listLeadership is scoped to the user, so roles outside their units are "not found".
  const row = (await listLeadership(user, {})).find((r) => r.id === id);
  if (!row) notFound();
  if (!canManageUnit(user, row.chapter_id, row.sub_chapter_id)) redirect("/management");
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Management", href: "/management" }, { label: row.volunteer_name, href: `/volunteers/${row.volunteer_id}` }, { label: "Edit role" }]}
        title={`Edit ${row.volunteer_name}'s management role`}
      />
      <div className="mb-4 max-w-3xl rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card">
        <DetailList
          items={[
            { label: "Role", value: row.role_name },
            { label: "Unit", value: `${row.chapter_name}${row.sub_chapter_name ? ` / ${row.sub_chapter_name}` : ""}` },
            { label: "Status", value: <StatusBadge status={row.status} /> },
          ]}
        />
      </div>
      <EditManagementForm id={id} startDate={row.start_date} endDate={row.end_date} notes={row.notes} returnTo={safeReturnTo(sp.returnTo)} fallback="/management" />
    </>
  );
}
