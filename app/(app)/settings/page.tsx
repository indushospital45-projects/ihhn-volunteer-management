import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { canManageReference, isGlobal, ROLE_LABELS } from "@/lib/permissions";
import { getAgeGroups } from "@/lib/data/analytics";
import { listRoles } from "@/lib/data/leadership";
import { listWorkAreas } from "@/lib/data/work-areas";
import { listSupportAreas } from "@/lib/data/support-areas";
import { listVolunteerCategories } from "@/lib/data/volunteer-categories";
import { CategoryIconCircle } from "@/components/category-chips";
import { ArrowDown, ArrowUp } from "lucide-react";
import { query, queryOne, SqlBuilder } from "@/lib/db";
import { ROLE_LEVEL_LABELS, type RoleLevel } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { enumParam, qs, strParam } from "@/lib/page-helpers";
import { Badge, Card, DetailList, EmptyState, PageHeader, Pagination, Table, Tabs, Td, Th } from "@/components/ui";
import { ChangePasswordForm } from "@/components/client/change-password-form";
import { AgeGroupsForm, LogoForm, SupportContactForm } from "@/components/forms/settings-forms";
import { getSupportContact } from "@/lib/support-contact";
import { EditLink } from "@/components/client/edit-link";
import { getLogoUrl } from "@/lib/branding";
import { ActionButton, DeleteButton } from "@/components/client/action-button";
import { FilterBar } from "@/components/client/filter-bar";

export const metadata = { title: "Settings" };

/** Audit record types as people see them ("leadership" is shown as "management"). */
function typeLabel(t: string): string {
  const names: Record<string, string> = { leadership: "management role", leadership_role: "management role type", program_plan: "program plan", work_area: "work area", support_area: "support area", volunteer_category: "volunteer category", chapter: "affiliation", sub_chapter: "chapter", chapter_member: "chapter member", affiliation_member: "affiliation member", board_member: "board member" };
  return names[t] ?? t.replace(/_/g, " ").replace(/-/g, " ");
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const admin = canManageReference(user);
  type SettingsTab = "profile" | "branding" | "age" | "roles" | "work-areas" | "volunteer-categories" | "support-areas" | "help" | "audit" | "system";
  const tabs: readonly SettingsTab[] = admin
    ? ["profile", "branding", "age", "roles", "work-areas", "volunteer-categories", "support-areas", "help", "audit", "system"]
    : ["profile"];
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
  } else if (tab === "help") {
    content = (
      <Card title="Contact support (Help page)" className="max-w-2xl">
        <p className="mb-4 text-sm text-slate-600">
          Everyone sees these details in the “Contact support” box on the <Link href="/help" className="text-brand-700 hover:underline">Help page</Link>.
        </p>
        <SupportContactForm initial={await getSupportContact()} />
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
      <Card title="Management roles" actions={<EditLink href="/settings/roles/new" create label="Add role" />}>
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
                      what="management role"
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
  } else if (tab === "work-areas") {
    const areas = await listWorkAreas(true);
    content = (
      <Card title="Work areas" actions={<EditLink href="/settings/work-areas/new" create label="Add work area" />}>
        <p className="mb-3 text-sm text-slate-600">
          The areas a program can cover (for example ticketing or mobilization). Programs select them with check boxes, and people tagged in a
          program&apos;s plan can be given one or more of the program&apos;s work areas.
        </p>
        {areas.length === 0 ? (
          <EmptyState title="No work areas yet" description="Add the areas your programs cover." action={<EditLink href="/settings/work-areas/new" create label="Add work area" />} />
        ) : (
          <Table>
            <thead><tr><Th>Order</Th><Th>Work area</Th><Th className="text-right">Programs</Th><Th className="text-right">Plan activities</Th><Th>Status</Th><Th className="text-right"> </Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {areas.map((w, i) => (
                <tr key={w.id} className={w.is_active ? "hover:bg-slate-50/70" : "bg-slate-50/60 text-slate-500"}>
                  <Td>
                    <div className="flex gap-1">
                      <ActionButton url={`/api/work-areas/${w.id}`} body={{ move: "up" }} variant="ghost" size="sm" label={<ArrowUp className="h-4 w-4" aria-label="Move up" />} success="Order updated" disabled={i === 0} />
                      <ActionButton url={`/api/work-areas/${w.id}`} body={{ move: "down" }} variant="ghost" size="sm" label={<ArrowDown className="h-4 w-4" aria-label="Move down" />} success="Order updated" disabled={i === areas.length - 1} />
                    </div>
                  </Td>
                  <Td className="font-medium">{w.name}</Td>
                  <Td className="text-right tabular-nums">{w.programs}</Td>
                  <Td className="text-right tabular-nums">{w.activities}</Td>
                  <Td>{w.is_active ? <Badge tone="green">Active</Badge> : <Badge>Deactivated</Badge>}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <EditLink href={`/settings/work-areas/${w.id}/edit`} label="Rename" />
                      <ActionButton
                        url={`/api/work-areas/${w.id}`}
                        body={{ is_active: !w.is_active }}
                        variant="ghost"
                        size="sm"
                        label={w.is_active ? "Deactivate" : "Reactivate"}
                        success={w.is_active ? "Work area deactivated" : "Work area reactivated"}
                        confirm={w.is_active ? { title: `Deactivate ${w.name}?`, message: "It stays on the programs and plan activities that already use it, but cannot be newly selected.", confirmLabel: "Deactivate", danger: true } : undefined}
                      />
                      <DeleteButton
                        url={`/api/work-areas/${w.id}`}
                        what="work area"
                        name={w.name}
                        iconOnly
                        deactivate={w.is_active ? { url: `/api/work-areas/${w.id}`, body: { is_active: false }, label: "Deactivate instead", success: "Work area deactivated" } : undefined}
                      />
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="mt-3 text-xs text-slate-500">Deactivated work areas stay on existing programs and plans but cannot be newly selected. A work area can be deleted only while nothing uses it.</p>
      </Card>
    );
  } else if (tab === "volunteer-categories") {
    const cats = await listVolunteerCategories(true);
    content = (
      <Card title="Volunteer categories" actions={<EditLink href="/settings/volunteer-categories/new" create label="Add category" />}>
        <p className="mb-3 text-sm text-slate-600">
          The choices of the Volunteer Categories section, the first section of the volunteer form, in this order. Volunteers choose one or more.
        </p>
        <Table>
          <thead><tr><Th>Order</Th><Th>Category</Th><Th className="text-right">Volunteers</Th><Th>Status</Th><Th className="text-right"> </Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {cats.map((c, i) => (
              <tr key={c.id} className={c.is_active ? "hover:bg-slate-50/70" : "bg-slate-50/60 text-slate-500"}>
                <Td>
                  <div className="flex gap-1">
                    <ActionButton url={`/api/volunteer-categories/${c.id}`} body={{ move: "up" }} variant="ghost" size="sm" label={<ArrowUp className="h-4 w-4" aria-label={`Move ${c.name} up`} />} success="Order updated" disabled={i === 0} />
                    <ActionButton url={`/api/volunteer-categories/${c.id}`} body={{ move: "down" }} variant="ghost" size="sm" label={<ArrowDown className="h-4 w-4" aria-label={`Move ${c.name} down`} />} success="Order updated" disabled={i === cats.length - 1} />
                  </div>
                </Td>
                <Td>
                  <div className="flex items-start gap-3">
                    <CategoryIconCircle icon={c.icon} colour={c.colour} size="sm" className={c.is_active ? undefined : "opacity-50"} />
                    <div className="min-w-0">
                      <div className="font-medium">{c.name}</div>
                      {c.description && <div className="text-xs text-slate-500">{c.description}</div>}
                    </div>
                  </div>
                </Td>
                <Td className="text-right tabular-nums">
                  {c.volunteers ? <Link href={`/volunteers?category=${c.id}`} className="text-brand-700 hover:underline">{c.volunteers}</Link> : 0}
                </Td>
                <Td>{c.is_active ? <Badge tone="green">Active</Badge> : <Badge>Deactivated</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <EditLink href={`/settings/volunteer-categories/${c.id}/edit`} label="Edit" />
                    <ActionButton
                      url={`/api/volunteer-categories/${c.id}`}
                      body={{ is_active: !c.is_active }}
                      variant="ghost"
                      size="sm"
                      label={c.is_active ? "Deactivate" : "Reactivate"}
                      success={c.is_active ? "Category deactivated" : "Category reactivated"}
                      confirm={c.is_active ? { title: `Deactivate ${c.name}?`, message: "Volunteers in this category keep it, but it can no longer be newly chosen.", confirmLabel: "Deactivate", danger: true } : undefined}
                    />
                    <DeleteButton
                      url={`/api/volunteer-categories/${c.id}`}
                      what="volunteer category"
                      name={c.name}
                      iconOnly
                      deactivate={c.is_active ? { url: `/api/volunteer-categories/${c.id}`, body: { is_active: false }, label: "Deactivate instead", success: "Category deactivated" } : undefined}
                    />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {cats.length === 0 && <EmptyState title="No volunteer categories yet" description="Add the first one with Add category." />}
        <p className="mt-3 text-xs text-slate-500">Deactivated categories stay on the volunteers who have them but cannot be newly chosen. A category can be deleted only while no volunteer has it.</p>
      </Card>
    );
  } else if (tab === "support-areas") {
    const areas = await listSupportAreas(true);
    content = (
      <Card title="Support areas" actions={<EditLink href="/settings/support-areas/new" create label="Add support area" />}>
        <p className="mb-3 text-sm text-slate-600">
          The options of &ldquo;Which area would you like to support?&rdquo; on the volunteer form, in this order. The option marked
          <Badge tone="blue">Other</Badge> asks the volunteer to describe their area; it can be renamed but not deactivated or deleted.
        </p>
        <Table>
          <thead><tr><Th>Order</Th><Th>Option</Th><Th className="text-right">Volunteers</Th><Th>Status</Th><Th className="text-right"> </Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {areas.map((a, i) => (
              <tr key={a.id} className={a.is_active ? "hover:bg-slate-50/70" : "bg-slate-50/60 text-slate-500"}>
                <Td>
                  <div className="flex gap-1">
                    <ActionButton url={`/api/support-areas/${a.id}`} body={{ move: "up" }} variant="ghost" size="sm" label={<ArrowUp className="h-4 w-4" aria-label="Move up" />} success="Order updated" disabled={i === 0} />
                    <ActionButton url={`/api/support-areas/${a.id}`} body={{ move: "down" }} variant="ghost" size="sm" label={<ArrowDown className="h-4 w-4" aria-label="Move down" />} success="Order updated" disabled={i === areas.length - 1} />
                  </div>
                </Td>
                <Td className="font-medium">
                  {a.name} {a.is_other && <Badge tone="blue">Other</Badge>}
                </Td>
                <Td className="text-right tabular-nums">{a.volunteers}</Td>
                <Td>{a.is_active ? <Badge tone="green">Active</Badge> : <Badge>Deactivated</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <EditLink href={`/settings/support-areas/${a.id}/edit`} label="Rename" />
                    {!a.is_other && (
                      <>
                        <ActionButton
                          url={`/api/support-areas/${a.id}`}
                          body={{ is_active: !a.is_active }}
                          variant="ghost"
                          size="sm"
                          label={a.is_active ? "Deactivate" : "Reactivate"}
                          success={a.is_active ? "Support area deactivated" : "Support area reactivated"}
                          confirm={a.is_active ? { title: `Deactivate ${a.name}?`, message: "Volunteers who chose it keep it, but it can no longer be newly selected.", confirmLabel: "Deactivate", danger: true } : undefined}
                        />
                        <DeleteButton
                          url={`/api/support-areas/${a.id}`}
                          what="support area"
                          name={a.name}
                          iconOnly
                          deactivate={a.is_active ? { url: `/api/support-areas/${a.id}`, body: { is_active: false }, label: "Deactivate instead", success: "Support area deactivated" } : undefined}
                        />
                      </>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-3 text-xs text-slate-500">Deactivated options stay on the volunteers who chose them but cannot be newly selected. An option can be deleted only while no volunteer has it.</p>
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
        <FilterBar fields={[{ name: "q", label: "Search", type: "text", placeholder: "Search summary or user…" }, { name: "type", label: "Record types", type: "select", options: types.map((t) => ({ value: t.entity_type, label: typeLabel(t.entity_type) })) }]} />
        <Table>
          <thead><tr><Th>When</Th><Th>User</Th><Th>Action</Th><Th>Summary</Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</Td>
                <Td className="text-xs">{r.user_email ?? "—"}</Td>
                <Td><Badge>{r.action}</Badge> <span className="text-xs text-slate-500">{typeLabel(r.entity_type)}</span></Td>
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
            The system is ready for an optional AI assistant that answers questions such as “Who leads the Houston chapter?” using only the records the signed-in user is allowed to see.
            It is not enabled. The core system works fully without any AI service or API key. See <code>docs/AI-ASSISTANT.md</code> for the plan.
          </p>
        </Card>
      </div>
    );
  }

  const labels: Record<string, string> = { profile: "Profile & password", branding: "Branding", age: "Age groups", roles: "Management roles", "work-areas": "Work areas", "volunteer-categories": "Volunteer categories", "support-areas": "Support areas", help: "Help & support", audit: "Audit log", system: "System" };
  return (
    <>
      <PageHeader title="Settings" description={isGlobal(user) ? "Your account and organisation-wide configuration." : "Your account."} />
      <Tabs active={tab} tabs={tabs.map((t) => ({ key: t, label: labels[t], href: `/settings${t === "profile" ? "" : `?tab=${t}`}` }))} />
      {content}
    </>
  );
}
