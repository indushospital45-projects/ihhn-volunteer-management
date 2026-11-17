import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="text-center">
        <h1 className="text-xl font-semibold text-slate-800">Page not found</h1>
        <Link href="/dashboard" className="mt-3 inline-block text-brand-700 underline">Go to dashboard</Link>
      </div>
    </div>
  );
}
