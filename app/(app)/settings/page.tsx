import { requireUser } from "@/lib/auth";
import { canManageReference, isGlobal, ROLE_LABELS } from "@/lib/permissions";
import { getAgeGroups } from "@/lib/data/analytics";
import { listRoles } from "@/lib/data/leadership";
import { query, queryOne, SqlBuilder } from "@/lib/db";
import { ROLE_LEVEL_LABELS, type RoleLevel } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { enumParam, qs, strParam } from "@/lib/page-helpers";
import { Badge, Card, DetailList, PageHeader, Pagination, Table, Tabs, Td, Th } from "@/components/ui";
import { ChangePasswordForm } from "@/components/client/change-password-form";
import { AgeGroupsForm, LogoForm } from "@/components/forms/settings-forms";
import { EditLink } from "@/components/client/edit-link";
import { getLogoUrl } from "@/lib/branding";
import { ActionButton, DeleteButton } from "@/components/client/action-button";
import { FilterBar } from "@/components/client/filter-bar";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const admin = canManageReference(user);
  type SettingsTab = "profile" | "branding" | "age" | "roles" | "audit" | "system";
  const tabs: readonly SettingsTab[] = admin ? ["profile", "branding", "age", "roles", "audit", "system"] : ["profile"];
  const tab = enumParam(sp.tab, tabs) ?? "profile";

  let content: React.ReactNode = null;
  if (tab === "profile") {
    content = (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Your profile">
          <DetailList items={[{ label: "Name", value: user.name }, { label: "Email", value: user.email }, { label: "Role", value: ROLE_LABELS[user.role] }]} />
          <p className="mt-4 text-xs text-slate-500">To change your name, role or access scope, ask an administrator.</p>
        </Card>
        <Card title="Change password"><ChangePasswordForm /></Card>
      </div>
    );
  } else if (tab === "branding") {
    content = (
      <Card title="Organisation logo" className="max-w-2xl">
        <p className="mb-4 text-sm text-slate-600">Shown in the sidebar and on the sign-in page for everyone.</p>
        <LogoForm current={await getLogoUrl()} />
      </Card>
    );
  } else if (tab === "age") {
    content = (
      <Card title="Age groups for analytics" className="max-w-2xl">
        <AgeGroupsForm initial={await getAgeGroups()} />
      </Card>
    );
  } else if (tab === "roles") {
    const roles = await listRoles(true);
    content = (
      <Card title="Leadership roles" actions={<EditLink href="/settings/roles/new" create label="Add role" />}>
        <Table>
          <thead><tr><Th>Role</Th><Th>Applies to</Th><Th>Max active per unit</Th><Th className="text-right">Active holders</Th><Th>Status</Th><Th className="text-right"> </Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {roles.map((r) => (
              <tr key={r.id}>
                <Td className="font-medium">{r.name}</Td>
                <Td>{ROLE_LEVEL_LABELS[r.level as RoleLevel]}</Td>
                <Td>{r.max_active_per_unit ?? "No limit"}</Td>
                <Td className="text-right tabular-nums">{r.active_count}</Td>
                <Td>{r.is_active ? <Badge tone="green">Active</Badge> : <Badge>Retired</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <EditLink href={`/settings/roles/${r.id}/edit`} />
                    <ActionButton url={`/api/leadership-roles/${r.id}`} body={{ is_active: !r.is_active }} variant="ghost" size="sm" label={r.is_active ? "Retire" : "Restore"} success="Role updated" />
                    <DeleteButton
                      url={`/api/leadership-roles/${r.id}`}
                      what="leadership role"
                      name={r.name}
                      iconOnly
                      deactivate={r.is_active ? { url: `/api/leadership-roles/${r.id}`, body: { is_active: false }, label: "Retire instead", success: "Role retired" } : undefined}
                    />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-3 text-xs text-slate-500">Retired roles cannot be newly assigned; existing assignments and history are kept.</p>
      </Card>
    );
  } else if (tab === "audit") {
    const page = Math.max(1, Number(sp.page) || 1);
    const b = new SqlBuilder();
    const q = strParam(sp.q);
    const type = strParam(sp.type, 40);
    if (q) b.where(`(a.summary ILIKE ${b.p(`%${q}%`)} OR a.user_email ILIKE ${b.p(`%${q}%`)})`);
    if (type) b.where(`a.entity_type = ${b.p(type)}`);
    const total = (await queryOne<{ n: number }>(`SELECT count(*) AS n FROM audit_logs a ${b.whereSql()}`, b.params))?.n ?? 0;
    const rows = await query<{ id: number; created_at: string; user_email: string | null; action: string; entity_type: string; summary: string; changes: Record<string, unknown> | null }>(
      `SELECT a.id, a.created_at, a.user_email, a.action, a.entity_type, a.summary, a.changes FROM audit_logs a ${b.whereSql()}
        ORDER BY a.created_at DESC LIMIT 50 OFFSET ${(page - 1) * 50}`,
      b.params,
    );
    const types = await query<{ entity_type: string }>("SELECT DISTINCT entity_type FROM audit_logs ORDER BY 1");
    content = (
      <>
        <FilterBar fields={[{ name: "q", label: "Search", type: "text", placeholder: "Search summary or user…" }, { name: "type", label: "Record types", type: "select", options: types.map((t) => ({ value: t.entity_type, label: t.entity_type.replace(/_/g, " ") })) }]} />
        <Table>
          <thead><tr><Th>When</Th><Th>User</Th><Th>Action</Th><Th>Summary</Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</Td>
                <Td className="text-xs">{r.user_email ?? "—"}</Td>
                <Td><Badge>{r.action}</Badge> <span className="text-xs text-slate-500">{r.entity_type.replace(/_/g, " ")}</span></Td>
                <Td>
                  {r.summary}
                  {r.changes && Object.keys(r.changes).length > 0 && (
                    <details className="mt-1 text-xs text-slate-500">
                      <summary className="cursor-pointer">Changed fields</summary>
                      <pre className="mt-1 whitespace-pre-wrap break-all">{JSON.stringify(r.changes, null, 1)}</pre>
                    </details>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={50} total={total} hrefFor={(p) => `/settings${qs({ tab: "audit", q, type }, { page: p })}`} />
      </>
    );
  } else {
    const stats = await queryOne<{ users: number; volunteers: number; tasks: number; audit: number; migrations: number; db_time: string }>(
      `SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM volunteers) AS volunteers, (SELECT count(*) FROM tasks) AS tasks,
              (SELECT count(*) FROM audit_logs) AS audit, (SELECT count(*) FROM schema_migrations) AS migrations, now()::text AS db_time`,
    );
    content = (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="System status">
          <DetailList
            items={[
              { label: "Database", value: <Badge tone="green">Connected</Badge> },
              { label: "Database time", value: stats?.db_time ?? "—" },
              { label: "Migrations applied", value: stats?.migrations ?? 0 },
              { label: "User accounts", value: stats?.users ?? 0 },
              { label: "Volunteer records", value: stats?.volunteers ?? 0 },
              { label: "Tasks", value: stats?.tasks ?? 0 },
              { label: "Audit log entries", value: stats?.audit ?? 0 },
            ]}
          />
        </Card>
        <Card title="AI assistant (optional, future phase)">
          <p className="text-sm text-slate-600">
            The system is ready for an optional AI assistant that answers questions such as “Who leads the Houston sub-chapter?” using only the records the signed-in user is allowed to see.
            It is not enabled. The core system works fully without any AI service or API key. See <code>docs/AI-ASSISTANT.md</code> for the plan.
          </p>
        </Card>
      </div>
    );
  }

  const labels: Record<string, string> = { profile: "Profile & password", branding: "Branding", age: "Age groups", roles: "Leadership roles", audit: "Audit log", system: "System" };
  return (
    <>
      <PageHeader title="Settings" description={isGlobal(user) ? "Your account and organisation-wide configuration." : "Your account."} />
      <Tabs active={tab} tabs={tabs.map((t) => ({ key: t, label: labels[t], href: `/settings${t === "profile" ? "" : `?tab=${t}`}` }))} />
      {content}
    </>
  );
}
