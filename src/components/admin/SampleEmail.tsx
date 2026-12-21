"use client";

import { useFormState } from "react-dom";
import { sendSampleEmailAction, type AdminFormState } from "@/app/admin/actions";
import { GhostSubmit } from "./FormBits";

/** One button: email me what a buyer gets. */
export default function SampleEmail({ to, emailOn }: { to: string; emailOn: boolean }) {
  const [state, action] = useFormState<AdminFormState, FormData>(sendSampleEmailAction, {});
  return (
    <form action={action} className="flex flex-col gap-4 border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-sans text-lg text-fg">See the ticket email</p>
        <p className="mt-0.5 font-sans text-sm text-muted">
          {emailOn ? `Sends a sample to ${to}. No ticket is made and nobody else gets it.` : "Email is not connected on this copy of the site."}
        </p>
        {state.message ? (
          <p role="status" className={`mt-2 font-sans text-sm ${state.ok ? "text-fg" : "text-danger"}`}>
            {state.message}
          </p>
        ) : null}
      </div>
      {emailOn ? <GhostSubmit pending="Sending">Send me a sample</GhostSubmit> : null}
    </form>
  );
}
