"use client";
import { useState } from "react";
import { FormError } from "@/components/client/form";
import { FormPage, useAfterSave } from "@/components/client/form-page";
import { api } from "@/components/client/api";
import { RoleTagSelect, type RoleTagOption, type RoleTagValue } from "./role-tag-select";

/** "Add volunteers" on an event page: tag several volunteers at once, each with an optional role at the event. */
export function EventVolunteersForm({ eventId, options }: { eventId: string; options: RoleTagOption[] }) {
  const done = useAfterSave();
  const [value, setValue] = useState<RoleTagValue[]>([]);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const back = `/events/${eventId}?tab=volunteers`;

  async function save() {
    if (!value.length) {
      setError("Select at least one volunteer");
      return;
    }
    setBusy(true);
    setFormError(null);
    const res = await api<{ added: number; changed: number }>(`/api/events/${eventId}/volunteers`, "POST", {
      volunteers: value.map((v) => ({ volunteer_id: v.id, role_at_event: v.role })),
    });
    setBusy(false);
    if (!res.ok) {
      setFormError(res.error);
      setError(res.fieldErrors ? Object.values(res.fieldErrors).find(Boolean) : undefined);
      return;
    }
    const n = res.data.added;
    done(n ? `${n} volunteer${n === 1 ? "" : "s"} added to the event` : "Volunteers saved", null, back);
  }

  return (
    <FormPage cancelHref={back} busy={busy} onSave={save} saveLabel={value.length > 1 ? `Add ${value.length} volunteers` : "Add volunteer"}>
      <FormError message={formError} />
      <RoleTagSelect
        label="Volunteers to add"
        options={options}
        value={value}
        onChange={(v) => {
          setValue(v);
          setError(undefined);
        }}
        placeholder="Type a name, volunteer ID, affiliation or chapter…"
        rolePlaceholder="Role at event (optional)"
        noOptionsText="There is no one you can add. Only volunteers in your own affiliation or chapter who are not tagged yet are listed."
        hint="Only volunteers in your own affiliation or chapter who are not yet tagged on this event are listed. Add a role such as Ticket desk, Stage or Hospitality if you like."
        error={error}
      />
    </FormPage>
  );
}
