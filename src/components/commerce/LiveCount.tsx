"use client";

import { useEffect, useState } from "react";

/** The number on the stream overlay. Refreshes itself every five seconds. */
export default function LiveCount({
  slug,
  initial,
  label,
  color,
}: {
  slug: string | null;
  initial: number | null;
  label: string | null;
  color: string;
}) {
  const [count, setCount] = useState(initial);

  useEffect(() => {
    const tick = async () => {
      try {
        const res = await fetch(`/api/availability${slug ? `?event=${encodeURIComponent(slug)}` : ""}`, {
          cache: "no-store",
        });
        if (res.ok) setCount(((await res.json()) as { spotsLeft: number }).spotsLeft);
      } catch {
        // keep the last number on screen
      }
    };
    const id = window.setInterval(tick, 5000);
    return () => clearInterval(id);
  }, [slug]);

  return (
    <div className="flex flex-col items-start" style={{ color }}>
      <span
        className="font-display leading-[0.8] tracking-tight tabular-nums"
        style={{ fontSize: "min(60vw, 90vh)" }}
        aria-live="polite"
      >
        {count ?? "–"}
      </span>
      {label ? (
        <span className="mt-[3vh] font-mono uppercase tracking-widest" style={{ fontSize: "max(12px, 3.2vw)" }}>
          {label}
        </span>
      ) : null}
    </div>
  );
}
