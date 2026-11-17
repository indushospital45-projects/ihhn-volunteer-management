import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <h1 className="text-lg font-semibold text-slate-800">Not found</h1>
      <p className="mt-2 text-sm text-slate-600">This record does not exist or is outside your access.</p>
      <Link href="/dashboard" className="mt-4 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">Back to dashboard</Link>
    </div>
  );
}
