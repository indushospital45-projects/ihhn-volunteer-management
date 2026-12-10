"use client";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/client/form";
import { money } from "@/lib/constants";

export interface TicketRow {
  /** stable React key */
  key: string;
  /** database id of an existing category (kept so it is updated in place) */
  id?: string;
  name: string;
  price: string;
  quantity_available: string;
  quantity_sold: string;
}

let seq = 0;
export const newTicketRow = (name = ""): TicketRow => ({ key: `new-${++seq}`, name, price: "", quantity_available: "", quantity_sold: "0" });

const num = (s: string) => (s.trim() === "" || Number.isNaN(Number(s.replace(/[,\s]/g, ""))) ? null : Number(s.replace(/[,\s]/g, "")));

/** Problems the server would also report, shown while typing (keys like "0.name"). */
export function ticketRowProblems(rows: TicketRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const name = r.name.trim().toLowerCase();
    if (name && seen.has(name)) out[`${i}.name`] = "Name used twice";
    seen.add(name);
    const avail = num(r.quantity_available);
    const sold = num(r.quantity_sold) ?? 0;
    if (avail !== null && sold > avail) out[`${i}.quantity_sold`] = "More than available";
  });
  return out;
}

/**
 * Editable "Ticket Categories" table: name, price, available (optional), sold and the calculated total.
 * `errors` are the form's field errors (server keys such as "ticket_categories.1.price").
 */
export function TicketCategoriesEditor({
  rows,
  onChange,
  currency,
  errors,
}: {
  rows: TicketRow[];
  onChange: (rows: TicketRow[]) => void;
  currency: string;
  errors: Record<string, string>;
}) {
  const live = ticketRowProblems(rows);
  const err = (i: number, k: keyof TicketRow) => errors[`ticket_categories.${i}.${k}`] || live[`${i}.${k}`];
  const set = (i: number, k: keyof TicketRow, value: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: value } : r)));
  const totals = rows.reduce(
    (t, r) => {
      const price = num(r.price) ?? 0;
      const sold = num(r.quantity_sold) ?? 0;
      const avail = num(r.quantity_available);
      return { sold: t.sold + sold, revenue: t.revenue + Math.round(price * sold * 100) / 100, available: avail === null ? t.available : (t.available ?? 0) + avail };
    },
    { sold: 0, revenue: 0, available: null as number | null },
  );
  const listError = errors.ticket_categories;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Ticket categories</caption>
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-2">Category<span className="ml-0.5 text-red-600" aria-hidden>*</span></th>
              <th scope="col" className="w-32 px-3 py-2">Price ({currency})<span className="ml-0.5 text-red-600" aria-hidden>*</span></th>
              <th scope="col" className="w-28 px-3 py-2">Available</th>
              <th scope="col" className="w-28 px-3 py-2">Sold</th>
              <th scope="col" className="w-36 px-3 py-2 text-right">Total</th>
              <th scope="col" className="w-12 px-2 py-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => {
              const total = (num(r.price) ?? 0) * (num(r.quantity_sold) ?? 0);
              const cell = (k: "name" | "price" | "quantity_available" | "quantity_sold", props: React.InputHTMLAttributes<HTMLInputElement>, label: string) => (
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
                  {cell("name", { placeholder: "e.g. VIP", maxLength: 80 }, "Category name")}
                  {cell("price", { inputMode: "decimal", placeholder: "0.00" }, "Price")}
                  {cell("quantity_available", { inputMode: "numeric", placeholder: "optional" }, "Tickets available")}
                  {cell("quantity_sold", { inputMode: "numeric", placeholder: "0" }, "Tickets sold")}
                  <td className="whitespace-nowrap px-3 py-2 pt-4 text-right align-top tabular-nums text-slate-700">{money(total, currency)}</td>
                  <td className="px-2 py-2 align-top">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-1 text-rose-600 hover:bg-rose-50"
                      aria-label={`Remove ${r.name || `row ${i + 1}`}`}
                      disabled={rows.length === 1}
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
              <td className="px-3 py-2" colSpan={2}>Total ({rows.length} categor{rows.length === 1 ? "y" : "ies"})</td>
              <td className="px-3 py-2 tabular-nums">{totals.available ?? "—"}</td>
              <td className="px-3 py-2 tabular-nums">{totals.sold}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(totals.revenue, currency)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {listError && <p className="text-xs font-medium text-red-600">{listError}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={() => onChange([...rows, newTicketRow()])} disabled={rows.length >= 30}>
          <Plus className="h-4 w-4" /> Add ticket category
        </Button>
        <p className="text-xs text-slate-500">
          Amount Received from Tickets is calculated: <b className="tabular-nums text-slate-700">{money(totals.revenue, currency)}</b>
        </p>
      </div>
    </div>
  );
}
