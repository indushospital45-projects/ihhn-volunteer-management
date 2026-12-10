"use client";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Field, FormError, Input, Select, Textarea } from "@/components/client/form";
import { FormPage, FormSection, useAfterSave } from "@/components/client/form-page";
import { useForm } from "@/components/client/use-form";
import { DEFAULT_EVENT_CURRENCY, EVENT_CURRENCIES, overCapacity } from "@/lib/constants";
import { newTicketRow, TicketCategoriesEditor, type TicketRow } from "./ticket-categories";
import { SponsorsEditor, type SponsorRow } from "./event-sponsors";

export interface EventInitial {
  id?: string;
  sub_chapter_id: string;
  event_name: string;
  event_date: string | null;
  venue: string | null;
  currency: string;
  ticket_categories: { id: string; name: string; price: number; quantity_available: number | null; quantity_sold: number }[];
  celebrity_guests: string | null;
  venue_capacity: number | null;
  total_attended: number | null;
  amount_pledged: number | null;
  funds_collected: number | null;
  funds_collected_as_of: string | null;
  sponsors: { id: string; category: string; sponsor_name: string; amount: number | null }[];
  admin_notes: string | null;
}

const str = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v));

export function EventForm({
  initial,
  chapters,
  returnTo,
}: {
  initial?: Partial<EventInitial>;
  /** chapters the user may add events to; one entry = fixed chapter */
  chapters: { id: string; name: string; parent: string }[];
  returnTo: string | null;
}) {
  const edit = !!initial?.id;
  const done = useAfterSave();
  const f = useForm({
    sub_chapter_id: initial?.sub_chapter_id ?? (chapters.length === 1 ? chapters[0].id : ""),
    event_name: initial?.event_name ?? "",
    event_date: initial?.event_date ?? "",
    venue: initial?.venue ?? "",
    currency: initial?.currency ?? DEFAULT_EVENT_CURRENCY,
    celebrity_guests: initial?.celebrity_guests ?? "",
    venue_capacity: str(initial?.venue_capacity),
    total_attended: str(initial?.total_attended),
    amount_pledged: str(initial?.amount_pledged),
    funds_collected: str(initial?.funds_collected),
    funds_collected_as_of: initial?.funds_collected_as_of ?? "",
    admin_notes: initial?.admin_notes ?? "",
    // an event saved earlier with an override keeps it until the numbers change
    confirm_over_capacity: overCapacity(initial?.total_attended, initial?.venue_capacity),
  });
  const [tickets, setTickets] = useState<TicketRow[]>(() =>
    initial?.ticket_categories?.length
      ? initial.ticket_categories.map((c) => ({
          key: c.id,
          id: c.id,
          name: c.name,
          price: str(c.price),
          quantity_available: str(c.quantity_available),
          quantity_sold: str(c.quantity_sold),
        }))
      : [newTicketRow("General")],
  );
  const [sponsors, setSponsors] = useState<SponsorRow[]>(() =>
    (initial?.sponsors ?? []).map((s) => ({
      key: s.id,
      id: s.id,
      category: s.category,
      sponsor_name: s.sponsor_name,
      amount: str(s.amount),
      savedWithoutAmount: s.amount === null,
    })),
  );
  const v = f.values;
  const num = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? null : Number(s));
  const over = overCapacity(num(v.total_attended), num(v.venue_capacity));
  const fixed = chapters.length === 1;

  async function save() {
    const body: Record<string, unknown> = {
      ...v,
      confirm_over_capacity: over && v.confirm_over_capacity,
      ticket_categories: tickets.map(({ key: _key, ...t }) => t),
      sponsors: sponsors.map(({ key: _key, savedWithoutAmount: _s, ...s }) => s),
    };
    const res = await f.submit<{ id: string }>(edit ? `/api/events/${initial!.id}` : "/api/events", edit ? "PATCH" : "POST", body);
    if (!res.ok) return;
    done(edit ? "Event updated" : "Event added", returnTo, `/events/${edit ? initial!.id : res.data.id}`);
  }

  const cancel = returnTo ?? (edit ? `/events/${initial!.id}` : v.sub_chapter_id ? `/sub-chapters/${v.sub_chapter_id}?tab=events` : "/events");
  const money = (key: "amount_pledged" | "funds_collected", label: string) => (
    <Field label={`${label} (${v.currency})`} error={f.errors[key]}>
      <Input inputMode="decimal" placeholder="0.00" {...f.bind(key)} />
    </Field>
  );

  return (
    <FormPage cancelHref={cancel} busy={f.busy} onSave={save} saveLabel={edit ? "Save changes" : "Add event"}>
      <FormError message={f.formError} />
      <FormSection title="Event">
        <Field label="Chapter" required error={f.errors.sub_chapter_id}>
          <Select {...f.bind("sub_chapter_id")} disabled={fixed}>
            {!fixed && <option value="">Select a chapter…</option>}
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>{c.name} – {c.parent}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Event Name" required error={f.errors.event_name} className="sm:col-span-2"><Input {...f.bind("event_name")} /></Field>
          <Field label="Date" error={f.errors.event_date}><Input type="date" {...f.bind("event_date")} /></Field>
          <Field label="Venue" error={f.errors.venue}><Input {...f.bind("venue")} /></Field>
          <Field label="Celebrity Guests" error={f.errors.celebrity_guests} className="sm:col-span-2"><Textarea rows={2} {...f.bind("celebrity_guests")} /></Field>
        </div>
      </FormSection>

      <FormSection title="Attendance">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Venue Capacity" error={f.errors.venue_capacity}><Input inputMode="numeric" {...f.bind("venue_capacity")} /></Field>
          <Field label="Total Attended" error={f.errors.total_attended}><Input inputMode="numeric" {...f.bind("total_attended")} /></Field>
        </div>
        {over && (
          <div role="alert" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
            <div className="space-y-2">
              <p>Total attended is higher than the venue capacity.</p>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300"
                  checked={v.confirm_over_capacity}
                  onChange={(e) => f.setValue("confirm_over_capacity", e.target.checked)}
                />
                Allow attendance above capacity (give the reason in Admin Notes)
              </label>
            </div>
          </div>
        )}
      </FormSection>

      <FormSection title="Funds">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Currency" error={f.errors.currency}>
            <Select {...f.bind("currency")}>
              {EVENT_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          {money("amount_pledged", "Amount Pledged")}
          {money("funds_collected", "Funds Collected")}
          <Field label="Funds collected till" error={f.errors.funds_collected_as_of} hint="The date the collected amount is counted up to.">
            <Input type="date" {...f.bind("funds_collected_as_of")} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Ticket Categories">
        <p className="text-sm text-slate-500">
          Add a row for each kind of ticket (e.g. General, VIP, Family Table, Student, Sponsor Table). Leave “Available” empty when there is no limit.
        </p>
        <TicketCategoriesEditor rows={tickets} onChange={setTickets} currency={v.currency} errors={f.errors} />
      </FormSection>

      <FormSection title="Sponsors">
        <p className="text-sm text-slate-500">
          Add a row for each sponsor. “Total sponsorship” is the sum of the amounts, in {v.currency}.
        </p>
        <SponsorsEditor rows={sponsors} onChange={setSponsors} currency={v.currency} errors={f.errors} />
      </FormSection>

      <FormSection title="Notes">
        <Field label="Admin Notes" required={over && v.confirm_over_capacity} error={f.errors.admin_notes} hint="Internal – not visible to read-only users.">
          <Textarea rows={4} {...f.bind("admin_notes")} />
        </Field>
      </FormSection>
    </FormPage>
  );
}
