"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { Check, Copy } from "lucide-react";
import { notifyWaitlistAction, type AdminFormState } from "@/app/admin/actions";
import { SaveButton } from "./FormBits";
import { btnGhost, card, label } from "./ui";

type Person = { email: string; name: string; told: boolean };

/**
 * Who asked to hear about this item, and the one button that tells them.
 * The button only appears when the item can actually be bought.
 */
export default function WaitingPanel({
  productId,
  people,
  buyable,
  emailOn,
}: {
  productId: string;
  people: Person[];
  buyable: boolean;
  emailOn: boolean;
}) {
  const [state, action] = useFormState<AdminFormState, FormData>(notifyWaitlistAction, {});
  const [copied, setCopied] = useState(false);
  const toTell = people.filter((p) => !p.told);
  const told = people.length - toTell.length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText((toTell.length ? toTell : people).map((p) => p.email).join(", "));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked: the list below can still be selected by hand.
    }
  };

  const hint = !toTell.length
    ? "Everyone here has been told. New sign-ups will show up as waiting."
    : !buyable
      ? "Add stock and put it on sale, then come back here to tell them."
      : emailOn
        ? "One email each, with a link straight to the item. Nobody sees anyone else's address, and nobody is emailed twice."
        : "Email is not connected yet. Copy the addresses and send from your own mail. Put them in BCC so nobody sees the others.";

  return (
    <section className={`${card} p-5 sm:p-6`}>
      <h2 className={label}>Waiting list</h2>
      <p className="mt-3 font-display text-5xl uppercase leading-none tracking-tight text-fg">
        {toTell.length}
        <span className="ml-3 font-sans text-base normal-case tracking-normal text-muted">
          waiting to hear{told ? ` · ${told} already told` : ""}
        </span>
      </p>
      <p className="mt-3 max-w-xl font-sans text-sm leading-relaxed text-muted">{hint}</p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {buyable && emailOn && toTell.length > 0 ? (
          <form action={action}>
            <input type="hidden" name="productId" value={productId} />
            <SaveButton pending="Sending">
              Email the {toTell.length} waiting
            </SaveButton>
          </form>
        ) : null}
        <button type="button" onClick={copy} className={btnGhost}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span aria-live="polite">{copied ? "Copied" : toTell.length ? "Copy addresses" : "Copy all addresses"}</span>
        </button>
      </div>

      {state.message ? (
        <p role="status" className={`mt-4 font-sans text-sm ${state.ok ? "text-fg" : "text-danger"}`}>
          {state.message}
        </p>
      ) : null}

      <details className="mt-5 border-t border-line pt-4">
        <summary className="cursor-pointer font-mono text-xs uppercase tracking-widest text-muted hover:text-fg">
          See who
        </summary>
        <ul className="mt-3">
          {people.map((p) => (
            <li key={p.email} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 font-sans text-sm">
              <span className="min-w-0 truncate text-fg">
                {p.name ? `${p.name} · ` : ""}
                <span className="text-muted">{p.email}</span>
              </span>
              <span className="shrink-0 font-mono text-xs uppercase tracking-widest text-muted">
                {p.told ? "Told" : "Waiting"}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
