"use client";

import { useFormStatus } from "react-dom";
import { clsx } from "clsx";

function Knob({ on, label }: { on: boolean; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={pending}
      className={clsx(
        "relative h-9 w-16 shrink-0 rounded-full border transition-colors disabled:opacity-60",
        on ? "border-accent bg-accent hover:bg-accent/85" : "border-fg/40 bg-transparent hover:border-fg hover:bg-fg/[0.06]"
      )}
    >
      <span
        className={clsx(
          "absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full transition-all duration-200",
          on ? "left-[calc(100%-1.75rem)] bg-bg" : "left-1 bg-fg/70"
        )}
      />
    </button>
  );
}

/** An on/off switch that submits a server action when flipped. */
export default function Switch({
  action,
  on,
  label,
  fields,
}: {
  action: (form: FormData) => void | Promise<void>;
  on: boolean;
  label: string;
  /** Hidden fields sent with the flip (they describe the NEW state). */
  fields: Record<string, string>;
}) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Knob on={on} label={label} />
    </form>
  );
}
