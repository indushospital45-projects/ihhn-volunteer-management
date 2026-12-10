import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listUsers } from "@/lib/data/users";
import { canManageUsers, ROLE_LABELS } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { Badge, PageHeader, Table, Td, Th } from "@/components/ui";
import { ResetPasswordButton } from "@/components/forms/user-forms";
import { EditLink } from "@/components/client/edit-link";
import { ActionButton, DeleteButton } from "@/components/client/action-button";

export const metadata = { title: "User Management" };

export default async function UsersPage() {
  const user = await requireUser();
  if (!canManageUsers(user)) redirect("/dashboard");
  const users = await listUsers();
  const isSuper = user.role === "super_admin";
  return (
    <>
      <PageHeader
        title="User Management"
        description="Accounts are created by administrators. New users receive a temporary password and must change it at first sign-in."
        actions={<EditLink href="/users/new" create label="Add user" size="md" />}
      />
      <Table>
        <thead>
          <tr>
            <Th>User</Th>
            <Th>Role</Th>
            <Th>Access scope</Th>
            <Th>Last sign-in</Th>
            <Th>Status</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {users.map((u) => {
            const editable = isSuper || u.role !== "super_admin";
            const self = u.id === user.id;
            return (
              <tr key={u.id} className={u.is_active ? undefined : "text-slate-400"}>
                <Td>
                  <div className="font-medium text-slate-800">{u.name}{self && <span className="ml-1 text-xs text-slate-400">(you)</span>}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </Td>
                <Td>{ROLE_LABELS[u.role]}</Td>
                <Td className="max-w-xs text-xs">{u.role === "super_admin" || u.role === "global_admin" ? "All affiliations" : u.scope_label ?? (u.role === "viewer" ? "All affiliations (read-only)" : <span className="text-red-600">No scope assigned</span>)}</Td>
                <Td className="whitespace-nowrap text-xs">{u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {u.is_active ? <Badge tone="green">Active</Badge> : <Badge>Deactivated</Badge>}
                    {u.must_change_password && u.is_active && <Badge tone="orange">Must change password</Badge>}
                    {u.locked_until && new Date(u.locked_until) > new Date() && <Badge tone="red">Locked</Badge>}
                  </div>
                </Td>
                <Td className="text-right">
                  {editable && (
                    <div className="flex flex-wrap justify-end gap-1">
                      <EditLink href={`/users/${u.id}/edit`} />
                      {!self && <ResetPasswordButton id={u.id} email={u.email} />}
                      {!self && (
                        <ActionButton
                          url={`/api/users/${u.id}`}
                          body={{ is_active: !u.is_active }}
                          label={u.is_active ? "Deactivate" : "Reactivate"}
                          variant="ghost"
                          success={u.is_active ? "User deactivated" : "User reactivated"}
                          confirm={u.is_active ? { title: `Deactivate ${u.name}?`, message: "They will be signed out immediately and cannot sign in. Their history is kept.", confirmLabel: "Deactivate", danger: true } : undefined}
                        />
                      )}
                      {!self && (
                        <DeleteButton
                          url={`/api/users/${u.id}`}
                          what="user"
                          name={`${u.name} (${u.email})`}
                          iconOnly
                          note="Only accounts that were never used can be deleted. Accounts with recorded activity should be deactivated so the history keeps the name."
                          deactivate={u.is_active ? { url: `/api/users/${u.id}`, body: { is_active: false }, success: "User deactivated" } : undefined}
                        />
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </>
  );
}
