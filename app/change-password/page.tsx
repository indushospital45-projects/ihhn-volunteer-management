import { requireUser } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/client/change-password-form";

export const metadata = { title: "Change password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 shadow-xl shadow-brand-900/5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Set a new password</h1>
        <p className="mt-1 text-sm text-slate-500">
          {user.mustChangePassword
            ? "Your account uses a temporary password. Choose a new one to continue."
            : "Choose a new password for your account."}
        </p>
        <div className="mt-6">
          <ChangePasswordForm redirectTo="/dashboard" />
        </div>
      </div>
    </div>
  );
}
