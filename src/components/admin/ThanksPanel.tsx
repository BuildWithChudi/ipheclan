"use client";

import { useFormState } from "react-dom";
import { sendThanksAction, type AdminFormState } from "@/app/admin/actions";
import { GhostSubmit } from "./FormBits";
import { card, label } from "./ui";

/**
 * After the event: a short note to everyone who was scanned in at the door.
 * Locked until the start time has passed. The words are the owner's own.
 */
export default function ThanksPanel({
  eventId,
  count,
  started,
  emailOn,
}: {
  eventId: string;
  count: number;
  started: boolean;
  emailOn: boolean;
}) {
  const [state, action] = useFormState<AdminFormState, FormData>(sendThanksAction, {});
  const ready = started && emailOn && count > 0;
  return (
    <section className={`${card} p-5`}>
      <p className={label}>After the event</p>
      <p className="mt-3 font-sans text-base text-fg">Thank everyone who came</p>
      <p className="mt-1 font-sans text-sm text-muted">
        {!started
          ? "Unlocks once the event has started. It goes to the people scanned in at the door, not to everyone who bought."
          : !emailOn
            ? "Email is not connected on this copy of the site."
            : count === 0
              ? "Nobody has been scanned in yet."
              : `One email each to the ${count} ${count === 1 ? "person" : "people"} scanned in at the door. Each starts with "Thank you" and their first name.`}
      </p>
      {ready ? (
        <form action={action} className="mt-5 flex flex-col gap-4">
          <input type="hidden" name="eventId" value={eventId} />
          <label className="flex flex-col gap-2">
            <span className={label}>Your message</span>
            <textarea
              name="message"
              rows={5}
              maxLength={1200}
              required
              defaultValue={state.fields?.message ?? ""}
              placeholder="Write it the way you would say it. No links."
              className="w-full border border-line bg-bg p-4 font-sans text-base leading-relaxed text-fg placeholder:text-muted focus:border-fg focus:outline-none"
            />
          </label>
          <div>
            <GhostSubmit pending="Sending">Send the thank-you</GhostSubmit>
          </div>
        </form>
      ) : null}
      {state.message ? (
        <p role="status" className={`mt-4 font-sans text-sm ${state.ok ? "text-fg" : "text-danger"}`}>
          {state.message}
        </p>
      ) : null}
    </section>
  );
}
