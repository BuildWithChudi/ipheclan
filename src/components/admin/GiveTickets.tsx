"use client";

import { useFormState } from "react-dom";
import { giveTicketsAction, type AdminFormState } from "@/app/admin/actions";
import Select from "@/components/ui/Select";
import { AdminField, SaveButton } from "./FormBits";
import { card, label } from "./ui";

/**
 * Give free tickets to one person: a giveaway winner, a guest, family.
 * Owners only. The tickets come out of the same room as the ones on sale,
 * so this can never oversell the event.
 */
export default function GiveTickets({ eventId, left, max }: { eventId: string; left: number; max: number }) {
  const [state, action] = useFormState<AdminFormState, FormData>(giveTicketsAction, {});
  const most = Math.max(0, Math.min(max, left));
  return (
    <section className={`${card} p-5`} aria-labelledby="give-heading">
      <p className={label}>Giveaways and guests</p>
      <p id="give-heading" className="mt-3 font-sans text-base text-fg">
        Give free tickets
      </p>
      <p className="mt-1 max-w-xl font-sans text-sm text-muted">
        They get the same ticket by email, with a QR code that scans at the door like any other. Nothing is charged.
        Each ticket takes one spot from the {left} still open.
      </p>
      {most === 0 ? (
        <p className="mt-4 font-sans text-sm text-fg">
          No spots are open. Raise the number of spots on the ticket above, then come back.
        </p>
      ) : (
        // The key resets the fields after a success, ready for the next winner.
        <form action={action} className="mt-5 flex flex-col gap-5" key={state.ok ? state.message : "form"}>
          <input type="hidden" name="eventId" value={eventId} />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <AdminField
              label="Their name"
              name="guestName"
              autoComplete="off"
              required
              minLength={2}
              maxLength={80}
              error={state.fields?.guestName}
              hint="Shown on the ticket and at the door."
            />
            <AdminField
              label="Their email"
              name="guestEmail"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              required
              error={state.fields?.guestEmail}
              hint="The ticket goes here. Check the spelling."
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="quantity" className={label}>
              How many
            </label>
            <Select
              id="quantity"
              name="quantity"
              defaultValue="1"
              className="sm:max-w-[12rem]"
              options={Array.from({ length: most }, (_, i) => ({
                value: String(i + 1),
                label: i === 0 ? "1 ticket" : `${i + 1} tickets`,
              }))}
            />
          </div>
          <div>
            <SaveButton pending="Sending">Send the tickets</SaveButton>
          </div>
        </form>
      )}
      {state.message ? (
        <p role="status" className={`mt-4 font-sans text-sm ${state.ok ? "text-fg" : "text-danger"}`}>
          {state.message}
        </p>
      ) : null}
    </section>
  );
}
