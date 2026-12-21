"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { CalendarDays, Ellipsis, Heart, Home, ReceiptText, ScanLine, ShieldCheck, ShoppingBag, Users } from "lucide-react";

type Tab = { href: string; label: string; icon: typeof Home; match: (p: string) => boolean; group: string };
const starts = (...roots: string[]) => (p: string) => roots.some((r) => p === r || p.startsWith(`${r}/`));

// The side rail shows all of these, grouped. The phone bar shows BAR below.
const TABS: Tab[] = [
  { href: "/admin", label: "Home", icon: Home, match: (p) => p === "/admin", group: "" },
  { href: "/admin/door", label: "Door", icon: ScanLine, match: starts("/admin/door"), group: "On the day" },
  { href: "/admin/guests", label: "Guests", icon: Users, match: starts("/admin/guests"), group: "On the day" },
  { href: "/admin/events", label: "Events", icon: CalendarDays, match: starts("/admin/events"), group: "Selling" },
  { href: "/admin/orders", label: "Orders", icon: ReceiptText, match: starts("/admin/orders"), group: "Selling" },
  { href: "/admin/shop", label: "Shop", icon: ShoppingBag, match: starts("/admin/shop"), group: "Selling" },
  { href: "/admin/fans", label: "Fans", icon: Heart, match: starts("/admin/fans"), group: "People" },
  { href: "/admin/team", label: "Team", icon: ShieldCheck, match: starts("/admin/team"), group: "People" },
];
const MORE: Tab = {
  href: "/admin/more",
  label: "More",
  icon: Ellipsis,
  match: starts("/admin/more", "/admin/events", "/admin/shop", "/admin/fans", "/admin/team", "/admin/products"),
  group: "",
};
const BAR = ["/admin", "/admin/door", "/admin/guests", "/admin/orders"];
const DOOR_ONLY = ["/admin/door", "/admin/guests"];

/** Thumb-reach tab bar on phones; a plain row of links in the header on desktop. */
export default function AdminNav({ placement, role }: { placement: "bar" | "side"; role: "owner" | "door" }) {
  // The door role only ever sees the two screens it can open.
  const allowed = role === "owner" ? TABS : TABS.filter((t) => DOOR_ONLY.includes(t.href));
  const tabs = placement === "side" ? allowed : role === "owner" ? [...allowed.filter((t) => BAR.includes(t.href)), MORE] : allowed;
  const real = usePathname() ?? "";
  // Light the tapped tab straight away. On a slow connection the page takes a
  // moment to follow, and a tab that does not react feels broken.
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [real]);
  const pathname = pending ?? real;

  if (placement === "side") {
    return (
      <nav aria-label="Admin" className="flex flex-col gap-1">
        {tabs.map((t, i) => {
          const active = t.match(pathname);
          const Icon = t.icon;
          const opensGroup = t.group && t.group !== tabs[i - 1]?.group;
          return (
            <Fragment key={t.href}>
            {opensGroup ? (
              <p className="mb-1 mt-5 px-3 font-mono text-xs uppercase tracking-widest text-muted/80">{t.group}</p>
            ) : null}
            <Link
              key={t.href}
              href={t.href}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) setPending(t.href);
              }}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "group relative flex min-h-11 items-center gap-3 rounded-md px-3 font-sans text-[15px] transition-colors",
                active ? "bg-fg/[0.07] font-medium text-fg" : "text-muted hover:bg-fg/[0.04] hover:text-fg"
              )}
            >
              <span
                aria-hidden
                className={clsx(
                  "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-accent transition-opacity",
                  active ? "opacity-100" : "opacity-0"
                )}
              />
              <Icon size={18} strokeWidth={active ? 2 : 1.5} />
              {t.label}
            </Link>
            </Fragment>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Admin"
      className={`fixed inset-x-0 bottom-0 z-40 grid ${tabs.length === 2 ? "grid-cols-2" : "grid-cols-5"} border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden`}
    >
      {tabs.map((t) => {
        const active = t.match(pathname);
        const Icon = t.icon;
        return (
          <Link
            key={t.href}
            href={t.href}
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) setPending(t.href);
            }}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex min-h-16 flex-col items-center justify-center gap-1.5 font-mono text-xs uppercase tracking-widest",
              active ? "text-fg" : "text-muted"
            )}
          >
            <Icon size={20} strokeWidth={active ? 2 : 1.5} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
