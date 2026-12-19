"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * One admin page failing must not look like the whole site is down. This
 * keeps the menu on screen, says plainly what happened and what to do, and
 * sends the reference to the developer.
 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ digest: error.digest ?? "", path: window.location.pathname, message: error.message }),
      keepalive: true,
    }).catch(() => {});
  }, [error]);

  return (
    <section className="max-w-xl">
      <div className="h-px w-12 bg-fg/40" />
      <h1 className="mt-6 font-display text-5xl uppercase leading-[0.9] tracking-tight text-fg sm:text-6xl">
        This page didn&apos;t load.
      </h1>
      <p className="mt-5 font-sans text-base leading-relaxed text-muted">
        Nothing was changed or lost, and the rest of the admin still works. Try again. If it keeps happening, send
        the reference below to your developer.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-12 items-center rounded-full bg-accent px-7 font-mono text-xs uppercase tracking-widest text-ink transition-transform hover:scale-[1.02]"
        >
          Try again
        </button>
        <Link
          href="/admin"
          className="inline-flex min-h-12 items-center rounded-full border border-line px-7 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg"
        >
          Admin home
        </Link>
      </div>
      <p className="mt-8 font-mono text-xs uppercase tracking-widest text-muted">
        Reference: <span className="select-all text-fg">{error.digest ?? "none"}</span>
      </p>
    </section>
  );
}
