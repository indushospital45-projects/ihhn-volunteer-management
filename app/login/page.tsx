import { redirect } from "next/navigation";
import { HeartHandshake } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getLogoUrl } from "@/lib/branding";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; expired?: string }> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : "/dashboard");
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/dashboard";
  const logoUrl = await getLogoUrl();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-600 via-brand-800 to-brand-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-brand-400/30 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <HeartHandshake className="h-5 w-5" />
          </span>
          <span className="font-display text-lg font-semibold">IHHN International</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="font-display text-4xl font-bold leading-tight tracking-tight">Bringing our global volunteer family together.</h2>
          <p className="mt-4 text-base text-brand-100/90">
            One place for every affiliation, from the US and Canada to the UK, Australia, the UAE and across Europe, to manage volunteers, management, programs and activities.
          </p>
        </div>
        <p className="relative text-sm text-brand-100/70">Indus Hospital &amp; Health Network</p>
      </div>

      <div className="flex items-center justify-center bg-white p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            {logoUrl ? (
              <img src={logoUrl} alt="Organisation logo" className="mb-8 max-h-14 max-w-[240px] object-contain" />
            ) : (
              <span className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-lift lg:hidden">
                <HeartHandshake className="h-5 w-5" />
              </span>
            )}
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Volunteer Management</p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">Welcome back</h1>
            <p className="mt-2 text-sm text-slate-500">Sign in with the account provided by your administrator.</p>
          </div>
          {sp.expired && <p className="mb-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">Your session has expired. Please sign in again.</p>}
          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
