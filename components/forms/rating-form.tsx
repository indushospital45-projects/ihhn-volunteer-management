"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, FormError, Select, Textarea } from "@/components/client/form";
import { StarPicker } from "@/components/client/star-picker";
import { useToast } from "@/components/client/toast";
import { api } from "@/components/client/api";

export interface RatingEventOption {
  id: string;
  label: string;
}

/** Saves one rating: POST /api/volunteers/{id}/ratings. */
export function saveRating(volunteerId: string, body: { rating: number; comment?: string; event_id?: string }) {
  return api<{ id: string; current_rating: number; average_rating: number; rating_count: number }>(`/api/volunteers/${volunteerId}/ratings`, "POST", body);
}

/** "Rate volunteer" on the volunteer profile: stars, an optional comment and an optional event. */
export function RateVolunteerPanel({ volunteerId, name, events }: { volunteerId: string; name: string; events: RatingEventOption[] }) {
  const router = useRouter();
  const toast = useToast();
  const hintId = useId();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [eventId, setEventId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) {
      setFieldErrors({ rating: "Choose 1 to 5 stars" });
      return;
    }
    setBusy(true);
    const res = await saveRating(volunteerId, { rating, comment, event_id: eventId });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setFieldErrors(res.fieldErrors ?? {});
      return;
    }
    setError(null);
    setFieldErrors({});
    setRating(null);
    setComment("");
    setEventId("");
    toast(`Rating saved: ${name} ${rating}/5`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <FormError message={error} />
      <div>
        <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
          Stars<span className="ml-0.5 text-red-600" aria-hidden>*</span>
        </span>
        <StarPicker value={rating} onChange={(n) => { setRating(n); setFieldErrors((f) => ({ ...f, rating: "" })); }} label={`Rate ${name}`} describedBy={hintId} />
        <span id={hintId} className={fieldErrors.rating ? "mt-1 block text-xs font-medium text-red-600" : "mt-1 block text-xs text-slate-500"}>
          {fieldErrors.rating || "Click a star, or use the arrow keys and press Enter."}
        </span>
      </div>
      {events.length > 0 && (
        <Field label="For event (optional)" error={fieldErrors.event_id}>
          <Select value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">General rating – no specific event</option>
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.label}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Comment (optional)" error={fieldErrors.comment} hint="Internal – not visible to read-only users.">
        <Textarea rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>Save rating</Button>
      </div>
    </form>
  );
}

/** Quick rating for one event on the event's Volunteers tab: choosing a star saves it straight away. */
export function QuickEventRating({ volunteerId, eventId, name, current }: { volunteerId: string; eventId: string; name: string; current: number | null }) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState<number | null>(current);
  const [busy, setBusy] = useState(false);

  async function rate(n: number) {
    if (busy) return;
    const before = value;
    setValue(n);
    setBusy(true);
    const res = await saveRating(volunteerId, { rating: n, event_id: eventId });
    setBusy(false);
    if (!res.ok) {
      setValue(before);
      toast(res.error, "error");
      return;
    }
    toast(`Rating saved: ${name} ${n}/5 for this event`);
    router.refresh();
  }

  return <StarPicker size="sm" value={value} onChange={rate} disabled={busy} label={`Rate ${name} for this event`} />;
}
