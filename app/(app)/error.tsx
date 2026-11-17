"use client";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
      <h1 className="text-lg font-semibold text-slate-800">Something went wrong</h1>
      <p className="mt-2 text-sm text-slate-600">The page could not be loaded. Please try again. If the problem continues, contact an administrator{error.digest ? ` and mention reference ${error.digest}` : ""}.</p>
      <button type="button" onClick={reset} className="btn mt-4 rounded-xl bg-brand-600 px-4 py-2 text-sm text-white hover:bg-brand-700">Try again</button>
    </div>
  );
}
