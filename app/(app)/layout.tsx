import { requireUser } from "@/lib/auth";
import { canManageUsers, canWrite, ROLE_LABELS } from "@/lib/permissions";
import { AppShell } from "@/components/client/shell";
import { getLogoUrl } from "@/lib/branding";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
      user={{ name: user.name, email: user.email, roleLabel: ROLE_LABELS[user.role] }}
      perms={{ users: canManageUsers(user), write: canWrite(user) }}
      logoUrl={await getLogoUrl()}
    >
      {children}
    </AppShell>
  );
}
