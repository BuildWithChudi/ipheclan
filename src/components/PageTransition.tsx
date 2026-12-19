"use client";

import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ReactNode, useEffect, useRef, useState } from "react";
import { isBarePath } from "@/lib/chrome";

const COVER_MS = 600;
// Shortest time the panel stays fully closed, so a fast page still gets a beat.
const HOLD_MS = 300;
// If a page has not arrived by now something is wrong: lift anyway.
const GIVE_UP_MS = 10_000;
const EASE = [0.76, 0, 0.24, 1] as const;

function titleFor(path: string) {
  if (path === "/") return "IPHE";
  if (path.startsWith("/about")) return "ABOUT";
  if (path.startsWith("/work")) return "WORK";
  if (path.startsWith("/clan")) return "THE CLAN";
  if (path.startsWith("/events")) return "EVENTS";
  if (path.startsWith("/checkout")) return "CHECKOUT";
  if (path.startsWith("/shop")) return "SHOP";
  if (path.startsWith("/t/")) return "TICKET";
  if (path.startsWith("/o/")) return "ORDER";
  if (path.startsWith("/privacy")) return "PRIVACY";
  return "";
}

export default function PageTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [overlayTitle, setOverlayTitle] = useState<string | null>(null);
  const activeRef = useRef(false);
  // Where we are heading and when the panel finished closing. The panel lifts
  // only once the new page is actually on screen, never on a fixed timer:
  // pages that read the database (shop, events) can take longer than the
  // animation, and lifting early showed the old page again for a moment.
  const pending = useRef<{ path: string; pushedAt: number } | null>(null);
  const liftTimer = useRef<ReturnType<typeof setTimeout>>();
  const giveUpTimer = useRef<ReturnType<typeof setTimeout>>();

  const lift = useRef(() => {
    clearTimeout(liftTimer.current);
    clearTimeout(giveUpTimer.current);
    pending.current = null;
    setOverlayTitle(null);
    activeRef.current = false;
  });

  // The route has changed: the new page is rendered underneath. Lift, but not
  // before the panel has been closed for HOLD_MS.
  useEffect(() => {
    const p = pending.current;
    if (!p || pathname !== p.path) return;
    window.scrollTo({ top: 0, behavior: "auto" });
    const wait = Math.max(0, HOLD_MS - (Date.now() - p.pushedAt));
    clearTimeout(liftTimer.current);
    liftTimer.current = setTimeout(() => lift.current(), wait);
  }, [pathname]);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];

    const handleClick = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const link = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      if (link.target && link.target !== "_self") return;
      if (link.hasAttribute("download")) return;

      const rawHref = link.getAttribute("href");
      if (!rawHref) return;
      if (
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Admin and the stream overlay have their own chrome: let the browser
      // load them as plain documents, with no transition panel.
      if (isBarePath(url.pathname)) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (activeRef.current) return;
      activeRef.current = true;
      setOverlayTitle(titleFor(url.pathname));

      const href = url.pathname + url.search + url.hash;
      const samePath = url.pathname === window.location.pathname;
      // Start fetching the page now, while the panel is still closing.
      router.prefetch(href);

      timers.push(
        setTimeout(() => {
          pending.current = { path: url.pathname, pushedAt: Date.now() };
          // The panel is closed, so jump to the top now. The next page must
          // mount at the top: its scroll animations measure on mount.
          window.scrollTo({ top: 0, behavior: "auto" });
          router.push(href);
          if (samePath) {
            // Only the query changed, so the path will not: nothing to wait on.
            window.scrollTo({ top: 0, behavior: "auto" });
            liftTimer.current = setTimeout(() => lift.current(), HOLD_MS);
          }
          giveUpTimer.current = setTimeout(() => lift.current(), GIVE_UP_MS);
        }, COVER_MS)
      );
    };

    const lifter = lift.current;
    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      timers.forEach(clearTimeout);
      lifter();
    };
  }, [router]);

  return (
    <>
      {children}
      <AnimatePresence mode="wait">
        {overlayTitle !== null && (
          <motion.div
            key="page-transition-panel"
            initial={{ y: "100%" }}
            animate={{ y: "0%" }}
            exit={{ y: "-100%" }}
            transition={{ duration: COVER_MS / 1000, ease: EASE }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-bg"
            aria-hidden
          >
            <motion.span
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{
                duration: 0.35,
                delay: 0.2,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="font-display leading-none tracking-tight text-fg"
              style={{ fontSize: "clamp(4rem, 14vw, 14rem)" }}
            >
              {overlayTitle}
            </motion.span>
            {/* Shows only when a page is slow, so a long wait never looks frozen. */}
            <span className="transition-wait absolute bottom-10 left-1/2 block h-px w-40 -translate-x-1/2 overflow-hidden bg-fg/15">
              <span className="block h-full w-1/3 bg-fg" />
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
