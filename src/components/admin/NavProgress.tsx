"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A hairline at the top of the admin that starts the moment a link is tapped
 * and finishes when the page has changed. It creeps towards 90% and waits
 * there, so a slow connection reads as "working", never as "stuck".
 */
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const [state, setState] = useState<"idle" | "going" | "done">("idle");
  const timer = useRef<number>();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith("/admin")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      clearTimeout(timer.current);
      setState("going");
    };
    // Capture phase: Next's <Link> cancels the click to do its own routing,
    // and by the time the event bubbles here it looks "handled".
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The address changed: the new page is here.
  useEffect(() => {
    setState((s) => (s === "going" ? "done" : s));
    timer.current = window.setTimeout(() => setState("idle"), 450);
    return () => clearTimeout(timer.current);
  }, [pathname, search]);

  // While the next page is on its way, the current one dims a little. This
  // does not depend on anything being preloaded, so it works on any network.
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-admin-root]");
    if (!root) return;
    if (state === "going") root.dataset.nav = "going";
    else delete root.dataset.nav;
  }, [state]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5">
      <div className={`nav-progress h-full origin-left bg-accent ${state}`} />
    </div>
  );
}
