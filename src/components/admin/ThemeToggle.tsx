"use client";

import { useState } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_COOKIE = "iphe_admin_theme";
export type AdminTheme = "dark" | "light";

/**
 * Switches the admin between dark and light. The choice is kept in a cookie so
 * the server renders the right theme on the next visit, with no flash.
 * Light is easier to read outdoors, which is where the door scanner gets used.
 */
export default function ThemeToggle({ initial }: { initial: AdminTheme }) {
  const [theme, setTheme] = useState<AdminTheme>(initial);

  const flip = () => {
    const next: AdminTheme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.querySelector<HTMLElement>("[data-admin-root]")?.setAttribute("data-theme", next);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", next === "light" ? "#F4F4F0" : "#0A0A0A");
    document.cookie = `${THEME_COOKIE}=${next}; path=/admin; max-age=31536000; samesite=lax`;
  };

  return (
    <button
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
  );
}
