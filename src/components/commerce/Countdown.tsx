"use client";

import { useEffect, useState } from "react";
import RollNumber from "./RollNumber";

const UNITS = [
  { key: "d", label: "Days", ms: 86_400_000 },
  { key: "h", label: "Hours", ms: 3_600_000 },
  { key: "m", label: "Minutes", ms: 60_000 },
  { key: "s", label: "Seconds", ms: 1000 },
] as const;

function split(msLeft: number) {
  let rest = Math.max(0, msLeft);
  return UNITS.map((u) => {
    const n = Math.floor(rest / u.ms);
    rest -= n * u.ms;
    return n;
  });
}

/**
 * Counts down to `target`. The server renders the numbers as of the request
 * (so the HTML is never empty), then the client ticks every second and each
 * digit rolls as it changes.
 */
export default function Countdown({
  target,
  serverNow,
  compact = false,
}: {
  target: string;
  serverNow: number;
  /** Smaller, for sitting inside another block. */
  compact?: boolean;
}) {
  const end = new Date(target).getTime();
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const parts = split(end - now);

  return (
    <div
      className="grid grid-cols-4"
      role="timer"
      aria-label={`${parts[0]} days, ${parts[1]} hours and ${parts[2]} minutes to go`}
    >
      {UNITS.map((u, i) => (
        <div
          key={u.key}
          className={`flex flex-col border-t border-line pt-4 sm:pt-6 ${i > 0 ? "border-l pl-3 sm:pl-6" : ""}`}
          aria-hidden
        >
          <span
            suppressHydrationWarning
            className={`font-display leading-none tracking-tight ${u.key === "s" ? "text-fg/45" : "text-fg"}`}
            style={{ fontSize: compact ? "clamp(2.5rem, 6vw, 4.25rem)" : "clamp(3rem, 13vw, 10rem)" }}
          >
            <RollNumber value={parts[i]} pad={2} />
          </span>
          <span className="mt-3 font-mono text-xs uppercase tracking-widest text-muted sm:mt-4 sm:text-xs">
            {u.label}
          </span>
        </div>
      ))}
    </div>
  );
}
