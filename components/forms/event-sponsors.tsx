"use client";
import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/client/form";
import { DEFAULT_SPONSOR_CATEGORY, isInKindCategory, money, SPONSOR_CATEGORIES } from "@/lib/constants";

export interface SponsorRow {
  /** stable React key */
  key: string;
  /** database id of an existing sponsor (kept so it is updated in place) */
  id?: string;
  category: string;
  sponsor_name: string;
  amount: string;
  /** saved earlier without an amount (e.g. moved from the old text field): may stay empty */
  savedWithoutAmount?: boolean;
}

let seq = 0;
export const newSponsorRow = (category = ""): SponsorRow => ({ key: `new-sponsor-${++seq}`, category, sponsor_name: "", amount: "" });

const num = (s: string) => (s.trim() === "" || Number.isNaN(Number(s.replace(/[,\s]/g, ""))) ? null : Number(s.replace(/[,\s]/g, "")));

/** Problems the server would also report, shown while typing (keys like "0.sponsor_name"). */
export function sponsorRowProblems(rows: SponsorRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const name = r.sponsor_name.trim().toLowerCase();
    if (name && seen.has(name)) out[`${i}.sponsor_name`] = "Sponsor listed twice";
    if (name) seen.add(name);
    const a = r.amount.trim();
    if (a && (num(a) === null || num(a)! < 0)) out[`${i}.amount`] = "Enter an amount of 0 or more";
  });
  return out;
}

/** "Total sponsorship" of the rows (amounts left empty count as 0). */
export const sponsorTotal = (rows: SponsorRow[]) => rows.reduce((t, r) => Math.round((t + (num(r.amount) ?? 0)) * 100) / 100, 0);

/**
 * Editable "Sponsors" table: Sponsor Category (suggestions or any text) | Sponsor Name | Amount.
 * Works like the Ticket Categories table: add row, remove row, edit inline.
 * `errors` are the form's field errors (server keys such as "sponsors.1.amount").
 */
export function SponsorsEditor({
  rows,
  onChange,
  currency,
  errors,
}: {
  rows: SponsorRow[];
  onChange: (rows: SponsorRow[]) => void;
  currency: string;
  errors: Record<string, string>;
}) {
  const listId = useId();
  const live = sponsorRowProblems(rows);
  const err = (i: number, k: "category" | "sponsor_name" | "amount") => errors[`sponsors.${i}.${k}`] || live[`${i}.${k}`];
  const set = (i: number, k: "category" | "sponsor_name" | "amount", value: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: value } : r)));
  const total = sponsorTotal(rows);

  return (
    <div className="space-y-3">
      <datalist id={listId}>
        {SPONSOR_CATEGORIES.map((c) => <option key={c} value={c} />)}
      </datalist>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 text-sm text-slate-500">No sponsors yet. Click “Add sponsor” to add one.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[600px] text-sm">
            <caption className="sr-only">Sponsors</caption>
            <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="w-48 px-3 py-2">Sponsor Category</th>
                <th scope="col" className="px-3 py-2">Sponsor Name<span className="ml-0.5 text-red-600" aria-hidden>*</span></th>
                <th scope="col" className="w-40 px-3 py-2">Amount ({currency})</th>
                <th scope="col" className="w-12 px-2 py-2"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => {
                const amountOptional = isInKindCategory(r.category) || !!r.savedWithoutAmount;
                const cell = (k: "category" | "sponsor_name" | "amount", props: React.InputHTMLAttributes<HTMLInputElement>, label: string) => (
                  <td className="px-3 py-2 align-top">
                    <Input
                      {...props}
                      aria-label={`${label}, row ${i + 1}`}
                      value={r[k]}
                      invalid={!!err(i, k)}
                      onChange={(e) => set(i, k, e.target.value)}
                      className="py-2"
                    />
                    {err(i, k) && <p className="mt-1 text-xs font-medium text-red-600">{err(i, k)}</p>}
                  </td>
                );
                return (
                  <tr key={r.key}>
                    {cell("category", { list: listId, placeholder: DEFAULT_SPONSOR_CATEGORY, maxLength: 60, autoComplete: "off" }, "Sponsor category")}
                    {cell("sponsor_name", { placeholder: "e.g. Acme Foundation", maxLength: 200, required: true }, "Sponsor name")}
                    {cell("amount", { inputMode: "decimal", placeholder: amountOptional ? "optional" : "0.00" }, "Amount")}
                    <td className="px-2 py-2 align-top">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-1 text-rose-600 hover:bg-rose-50"
                        aria-label={`Remove ${r.sponsor_name || `sponsor ${i + 1}`}`}
                        onClick={() => onChange(rows.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50 text-sm font-medium text-slate-700">
              <tr>
                <td className="px-3 py-2" colSpan={2}>Total sponsorship ({rows.length} sponsor{rows.length === 1 ? "" : "s"})</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{money(total, currency)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {errors.sponsors && <p className="text-xs font-medium text-red-600">{errors.sponsors}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={() => onChange([...rows, newSponsorRow()])} disabled={rows.length >= 200}>
          <Plus className="h-4 w-4" /> Add sponsor
        </Button>
        <p className="text-xs text-slate-500">
          Category: choose a suggestion or type your own. The amount can be left empty for In-kind sponsors.
        </p>
      </div>
    </div>
  );
}
