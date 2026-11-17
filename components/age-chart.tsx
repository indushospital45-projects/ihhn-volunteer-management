import type { AgeSummary } from "@/lib/age";
import { DonutChart } from "./charts";

export function AgeChart({ summary, compact }: { summary: AgeSummary; compact?: boolean }) {
  return (
    <div>
      <DonutChart
        data={summary.buckets.filter((b) => b.count > 0).map((b) => ({ label: b.label, value: b.count }))}
        size={compact ? 140 : 180}
        centerLabel="with age"
        emptyText={summary.total ? "No dates of birth recorded yet" : "No volunteers yet"}
      />
      <p className="mt-3 text-xs text-slate-500">
        {summary.eligible} of {summary.total} volunteer{summary.total === 1 ? "" : "s"} in the age groups
        {summary.missing > 0 && <> · {summary.missing} without date of birth</>}
        {summary.outside > 0 && <> · {summary.outside} outside the configured groups</>}. Percentages are of volunteers with a recorded age.
      </p>
    </div>
  );
}
