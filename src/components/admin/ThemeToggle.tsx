"use client";

import { useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_COOKIE, type AdminTheme } from "@/lib/admin-theme";
import { wipeFrames } from "@/lib/theme-wipe";


/**
 * Switches the admin between dark and light. The choice is kept in a cookie so
 * the server renders the right theme on the next visit, with no flash.
 * Light is easier to read outdoors, which is where the door scanner gets used.
 */
export default function ThemeToggle({ initial }: { initial: AdminTheme }) {
  const [theme, setTheme] = useState<AdminTheme>(initial);

  const [note, setNote] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const noteTimer = useRef<number>();

  const apply = (next: AdminTheme) => {
    document.querySelector<HTMLElement>("[data-admin-root]")?.setAttribute("data-theme", next);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", next === "light" ? "#F4F4F0" : "#0A0A0A");
    document.cookie = `${THEME_COOKIE}=${next}; path=/admin; max-age=31536000; samesite=lax`;
  };

  const flip = () => {
    const next: AdminTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);

    const root = document.documentElement;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = button.current?.getBoundingClientRect();
    if (!doc.startViewTransition || still || !box) {
      apply(next);
      return;
    }

    // The new theme spreads out from the button itself: dark creeps across
    // the page in tendrils, light breaks out in rays. See lib/theme-wipe.ts.
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    root.dataset.wipe = next;
    const transition = doc.startViewTransition(() => apply(next));
    transition.ready
      .then(() => {
        const frames = wipeFrames(next, x, y, window.innerWidth, window.innerHeight);
        root.animate(
          { clipPath: frames },
          { duration: next === "dark" ? 1400 : 900, easing: "linear", pseudoElement: "::view-transition-new(root)", fill: "both" }
        );
        if (next === "light") {
          root.animate(
            { filter: ["brightness(1.9) saturate(0.6)", "brightness(1)"] },
            { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" }
          );
        }
      })
      .catch(() => {});
    transition.finished.finally(() => {
      delete root.dataset.wipe;
    });

    clearTimeout(noteTimer.current);
    setNote(next === "light" ? "Let there be light." : "Lights out.");
    noteTimer.current = window.setTimeout(() => setNote(null), 2200);
  };

  return (
    <span className="relative inline-flex">
    <button
      ref={button}
      type="button"
      onClick={flip}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-fg transition-colors hover:border-fg"
    >
      <Sun
        size={16}
        strokeWidth={1.5}
        className={`absolute transition-all duration-500 ${theme === "dark" ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"}`}
      />
      <Moon
        size={16}
        strokeWidth={1.5}
        className={`absolute transition-all duration-500 ${theme === "light" ? "rotate-0 scale-100 opacity-100" : "rotate-90 scale-50 opacity-0"}`}
      />
    </button>
      {/* A line that shows for two seconds after the switch. Decoration only. */}
      <span
        aria-hidden
        className={`pointer-events-none absolute right-0 top-full z-50 mt-2 whitespace-nowrap md:bottom-full md:top-auto md:mb-2 md:mt-0 rounded-full border border-line bg-surface px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-fg transition-all duration-500 md:left-0 md:right-auto ${
          note ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
        }`}
      >
        {note ?? "\u00a0"}
      </span>
    </span>
  );
}
