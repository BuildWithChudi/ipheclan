import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import AdminNav from "@/components/admin/AdminNav";
import NavProgress from "@/components/admin/NavProgress";
import ThemeToggle from "@/components/admin/ThemeToggle";
import { THEME_COOKIE, type AdminTheme } from "@/lib/admin-theme";
import { redirect } from "next/navigation";
import { requireAdmin, stillAdmin } from "@/lib/commerce/auth";
import { getRepo } from "@/lib/commerce/repo";
import { SCHEMA_VERSION } from "@/lib/commerce/repo/types";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Iphe Admin" },
  robots: { index: false, follow: false },
};

const readTheme = (): AdminTheme => (cookies().get(THEME_COOKIE)?.value === "light" ? "light" : "dark");

// viewport-fit=cover lets the tab bar sit above the iPhone home indicator.
export function generateViewport(): Viewport {
  return {
    themeColor: readTheme() === "light" ? "#F4F4F0" : "#0A0A0A",
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = requireAdmin("door");
  // Removed or re-roled since they signed in? Out, and sign in again.
  if (!(await stillAdmin(admin))) redirect("/admin/logout");
  const repo = await getRepo();
  const theme = readTheme();

  const home = admin.role === "owner" ? "/admin" : "/admin/door";
  const practice =
    repo.kind === "memory" ? (
      <p className="border-b border-line bg-surface px-5 py-2 text-center font-mono text-xs uppercase tracking-widest text-muted">
        Practice mode · No database connected · Wiped on restart
      </p>
    ) : null;
  const behind =
    admin.role === "owner" && (await repo.schemaVersion().catch(() => 0)) < SCHEMA_VERSION ? (
      <p role="alert" className="border-b border-line bg-surface px-5 py-3 text-center font-sans text-sm text-fg">
        The database is behind the site&apos;s code, so some pages may show less than they should. Developer: run{" "}
        <span className="font-mono text-xs">supabase/schema.sql</span> in Supabase.
      </p>
    ) : null;
  const signOutButton = (
    <form action={logoutAction}>
      <button
        type="submit"
        className="min-h-10 font-mono text-xs uppercase tracking-widest text-muted transition-colors hover:text-fg"
      >
        Sign out
      </button>
    </form>
  );

  return (
    <div
      data-admin-root
      data-theme={theme}
      className="min-h-screen bg-bg text-fg transition-colors duration-300 md:grid md:grid-cols-[15rem_minmax(0,1fr)]"
    >
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {/* Wide screens: a side rail that stays put. Every destination is one
          click away and labelled, and the page itself gets the full width. */}
      <aside className="sticky top-0 hidden h-screen flex-col justify-between border-r border-line px-4 py-6 md:flex">
        <div>
          <Link href={home} className="flex items-baseline gap-3 px-3 transition-opacity hover:opacity-70">
            <span className="font-display text-3xl uppercase leading-none tracking-tight">Iphe</span>
            <span className="font-mono text-xs uppercase tracking-widest text-muted">Admin</span>
          </Link>
          <div className="mt-10">
            <AdminNav placement="side" role={admin.role} />
          </div>
        </div>
        <div className="flex flex-col gap-4 px-3">
          <p className="truncate font-sans text-sm text-muted" title={admin.email}>
            {admin.email}
            <span className="mt-1 block font-mono text-xs uppercase tracking-widest">{admin.role === "owner" ? "Owner" : "Door"}</span>
          </p>
          <div className="flex items-center justify-between border-t border-line pt-4">
            {signOutButton}
            <ThemeToggle initial={theme} />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Phones: a slim top bar, with the tabs in thumb reach at the bottom. */}
        <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-3">
            <Link href={home} className="flex items-baseline gap-3 transition-opacity hover:opacity-70">
              <span className="font-display text-2xl uppercase leading-none tracking-tight">Iphe</span>
              <span className="font-mono text-xs uppercase tracking-widest text-muted">Admin</span>
            </Link>
            <div className="flex items-center gap-4">
              <ThemeToggle initial={theme} />
              {signOutButton}
            </div>
          </div>
        </header>
        {practice}
        {behind}
        <main className="mx-auto max-w-5xl px-5 pb-32 pt-8 md:px-10 md:pb-20 md:pt-12">{children}</main>
      </div>
      <AdminNav placement="bar" role={admin.role} />
    </div>
  );
}
