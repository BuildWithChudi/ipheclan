"use client";

import { useFormState } from "react-dom";
import { saveEventAction, type AdminFormState } from "@/app/admin/actions";
import { AdminField, AdminTextArea, FormMessage, SaveButton } from "./FormBits";
import { input, label } from "./ui";
import Select from "@/components/ui/Select";

export type EventFormValues = {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  startsAtLocal: string;
  timezone: string;
  venue: string;
  address: string;
  city: string;
  country: string;
  clientTodo: string;
};

const ZONES = [
  { id: "Africa/Lagos", name: "Lagos time" },
  { id: "Europe/London", name: "London time" },
  { id: "America/Toronto", name: "Toronto time" },
];

export default function EventForm({ values }: { values: EventFormValues }) {
  const [state, action] = useFormState<AdminFormState, FormData>(saveEventAction, {});
  const f = state.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-5">
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <AdminField label="Event name" name="title" defaultValue={values.title} required error={f.title} />
      <AdminField
        label="Link"
        name="slug"
        defaultValue={values.slug}
        error={f.slug}
        hint="The end of the web address: ipheclan.com/events/this-bit. Leave empty to make one from the name."
        autoCapitalize="none"
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <AdminField
          label="Date and start time"
          name="startsAt"
          type="datetime-local"
          defaultValue={values.startsAtLocal}
          error={f.startsAt}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor="timezone" className={label}>
            That time is in
          </label>
          <Select id="timezone" name="timezone" defaultValue={values.timezone} options={ZONES.map((z) => ({ value: z.id, label: z.name }))} />
        </div>
      </div>
      <AdminField label="Venue" name="venue" defaultValue={values.venue} />
      <AdminField label="Address" name="address" defaultValue={values.address} />
      <div className="grid grid-cols-2 gap-5">
        <AdminField label="City" name="city" defaultValue={values.city} />
        <AdminField
          label="Country code"
          name="country"
          defaultValue={values.country}
          maxLength={2}
          placeholder="NG"
          error={f.country}
          autoCapitalize="characters"
        />
      </div>
      <AdminField
        label="One-line summary"
        name="summary"
        defaultValue={values.summary}
        hint="Shown large on the event page and in search results."
      />
      <AdminTextArea
        label="Description"
        name="description"
        rows={6}
        defaultValue={values.description}
        hint="What happens, what's included. Leave a blank line between paragraphs."
      />
      <AdminTextArea
        label="Open questions (blocks publishing)"
        name="clientTodo"
        rows={3}
        defaultValue={values.clientTodo}
        hint="While there is anything written here the event cannot go live. Clear it once everything above is confirmed."
      />
      <FormMessage state={state} />
      <div>
        <SaveButton>{values.id ? "Save event" : "Create event"}</SaveButton>
      </div>
    </form>
  );
}
