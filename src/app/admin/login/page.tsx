import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginForm from "@/components/admin/LoginForm";
import { adminMode, getAdmin } from "@/lib/commerce/auth";
import { devLoginAction } from "../actions";
import { btnPrimary } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin sign in", robots: { index: false, follow: false } };

export default function LoginPage() {
  const admin = getAdmin();
  if (admin) redirect(admin.role === "owner" ? "/admin" : "/admin/door");
  const mode = adminMode();

  return (
    <main className="flex min-h-screen flex-col justify-center bg-bg px-6 py-16">
      <div className="mx-auto w-full max-w-sm">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Iphe Clan · Admin</p>
        <h1 className="mt-6 font-display text-6xl uppercase leading-none tracking-tight text-fg">Sign in</h1>

        {mode === "supabase" ? (
          <LoginForm />
        ) : mode === "dev" ? (
          <form action={devLoginAction} className="mt-10 flex flex-col gap-5">
            <p className="font-sans text-base text-muted">
              Local development: no database is connected, so there is no
              password. Everything here lives in memory and is wiped when the
              server restarts.
            </p>
            <button type="submit" className={btnPrimary}>
              Continue as admin
            </button>
          </form>
        ) : (
          <p className="mt-10 font-sans text-base text-muted">
            The admin is switched off because no database is connected. Set{" "}
            <code className="font-mono text-fg">SUPABASE_URL</code> and{" "}
            <code className="font-mono text-fg">SUPABASE_SERVICE_ROLE_KEY</code> to turn it on.
          </p>
        )}
      </div>
    </main>
  );
}
