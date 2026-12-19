"use client";

import { Minus, Plus } from "lucide-react";

export default function Stepper({
  value,
  min = 1,
  max,
  onChange,
  label,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const btn =
    "flex h-12 w-12 items-center justify-center text-fg transition-colors hover:bg-line disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="inline-flex items-center border border-line" role="group" aria-label={label}>
      <button
        type="button"
        data-cursor="hover"
        className={btn}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`Fewer: ${label}`}
      >
        <Minus size={16} strokeWidth={1.5} />
      </button>
      <span
        className="w-10 text-center font-display text-2xl leading-none text-fg tabular-nums"
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        data-cursor="hover"
        className={btn}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`More: ${label}`}
      >
        <Plus size={16} strokeWidth={1.5} />
      </button>
    </div>
  );
}
