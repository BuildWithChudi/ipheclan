"use client";

import { useFormState } from "react-dom";
import { joinWaitlistAction, type FormState } from "@/app/actions/commerce";
import ConsentBox from "./ConsentBox";
import Field from "./Field";
import Honeypot from "./Honeypot";
import SubmitCTA from "./SubmitCTA";

export default function WaitlistForm({
  productId,
  cta = "Join the waitlist",
  done = "If a spot opens up, we'll message you.",
}: {
  productId: string;
  cta?: string;
  /** What the confirmation says once they have joined. */
  done?: string;
}) {
  const [state, action] = useFormState<FormState, FormData>(joinWaitlistAction, {});

  if (state.ok) {
    return (
      <div className="border border-line p-6" role="status">
        <p className="font-display text-4xl uppercase leading-none tracking-tight text-fg">
          You&apos;re on the list.
        </p>
        <p className="mt-4 font-sans text-base text-muted">
          {done}
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="relative flex flex-col gap-5" noValidate>
      <input type="hidden" name="productId" value={productId} />
      <Honeypot />
      <Field
        label="Email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        error={state.fields?.email}
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="First name" name="name" autoComplete="given-name" optional error={state.fields?.name} />
        <Field
          label="WhatsApp"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="e.g. +234 801 234 5678"
          optional
          error={state.fields?.phone}
        />
      </div>
      <ConsentBox id="waitlistConsent" />
      {state.message ? (
        <p role="alert" className="font-sans text-sm text-danger">
          {state.message}
        </p>
      ) : null}
      <div>
        <SubmitCTA full>{cta}</SubmitCTA>
      </div>
    </form>
  );
}
