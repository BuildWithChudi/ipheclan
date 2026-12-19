"use client";

import { useEffect, useState } from "react";

/**
 * Counts down the 15 minute hold on an unpaid order, from the time the server
 * says it ends. Announced once to screen readers, not every second.
 */
export default function HoldTimer({ until, serverNow }: { until: string; serverNow: number }) {
  const end = new Date(until).getTime();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((end - now) / 1000));
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <p className="inline-flex items-center gap-3 border border-fg/25 px-4 py-3 font-mono text-xs uppercase tracking-widest text-fg" role="timer">
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/70" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
      </span>
      <span className="sr-only">Your spot is held for about {Math.ceil(left / 60)} more minutes.</span>
      <span aria-hidden>
        {left > 0 ? "Held for you for" : "Hold ended"}{" "}
        {left > 0 ? (
          <span suppressHydrationWarning className="tabular-nums">
            {mm}:{ss}
          </span>
        ) : null}
      </span>
    </p>
  );
}
