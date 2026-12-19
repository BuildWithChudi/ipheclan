"use client";

import { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { clsx } from "clsx";
import Magnetic from "@/components/Magnetic";

/** The submit button for commerce forms. Matches MagneticCTA's look. */
export default function SubmitCTA({
  children,
  pendingLabel = "One moment",
  variant = "primary",
  full = false,
  disabled = false,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: "primary" | "ghost";
  full?: boolean;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Magnetic radius={100} strength={0.25} className={full ? "!block w-full" : undefined}>
      <button
        type="submit"
        disabled={pending || disabled}
        data-cursor="hover"
        className={clsx(
          "inline-flex min-h-[52px] items-center justify-center rounded-full px-8 py-4 font-mono text-xs uppercase tracking-widest transition-colors disabled:opacity-60",
          full && "w-full",
          variant === "primary"
            ? "bg-accent text-bg hover:bg-accent/90"
            : "border border-fg/80 text-fg hover:border-fg"
        )}
      >
        {pending ? pendingLabel : children}
      </button>
    </Magnetic>
  );
}
