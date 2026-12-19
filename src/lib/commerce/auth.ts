import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminEmails, appSecret, isProduction, supabaseEnv } from "./env";
import { getRepo } from "./repo";
import { supabaseFetch } from "./supabase";
import type { AdminRole } from "./types";

const COOKIE = "iphe_admin";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
export const DEV_ADMIN = "dev@localhost";

export type Admin = { email: string; role: AdminRole };

/**
 * Who gets in:
 *  - anyone named in ADMIN_EMAILS (always an owner: the way back in if the
 *    team list is ever emptied), and
 *  - anyone on the team list (Setup > Team), as the role they were given.
 * Passwords are Supabase Auth's. There is no sign-up anywhere.
 *
 * dev: no Supabase configured and not a production build. One click.
 * off: a production build with no Supabase. Admin is closed.
 */
export function adminMode(): "supabase" | "dev" | "off" {
  if (supabaseEnv()) return "supabase";
  return isProduction() ? "off" : "dev";
}

const sign = (payload: string) =>
  createHmac("sha256", appSecret()).update(payload).digest("base64url");

/** The role this email holds right now, or null if it holds none. */
export async function roleFor(email: string): Promise<AdminRole | null> {
  const clean = email.trim().toLowerCase();
  const mode = adminMode();
  if (mode === "dev") return clean === DEV_ADMIN ? "owner" : null;
  if (mode !== "supabase") return null;
  if (adminEmails().includes(clean)) return "owner";
  const member = await (await getRepo()).getTeamMember(clean);
  return member?.role ?? null;
}

function setSession(email: string, role: AdminRole) {
  const payload = Buffer.from(
    JSON.stringify({ email, role, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS })
  ).toString("base64url");
  cookies().set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** The signed-in admin from the signed cookie, or null. */
export function getAdmin(): Admin | null {
  if (adminMode() === "off") return null;
  const raw = cookies().get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, mac] = raw.split(".");
  if (!payload || !mac) return null;
  const expected = sign(payload);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { email, role, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      email: string;
      role?: AdminRole;
      exp: number;
    };
    if (typeof email !== "string" || exp < Date.now() / 1000) return null;
    if (role !== "owner" && role !== "door") return null;
    return { email, role };
  } catch {
    return null;
  }
}

/**
 * Call at the top of every admin page, action and route. Owner-only unless
 * told the door role is enough, so anything new is locked down by default.
 */
export function requireAdmin(least: AdminRole = "owner"): Admin {
  const admin = getAdmin();
  if (!admin) redirect("/admin/login");
  if (least === "owner" && admin.role !== "owner") redirect("/admin/door");
  return admin;
}

/**
 * The cookie says who someone was when they signed in. This asks the list
 * again, so removing a person (or changing their role) takes effect on their
 * next page, not when their cookie runs out. The admin layout calls it.
 */
export async function stillAdmin(admin: Admin): Promise<boolean> {
  return (await roleFor(admin.email)) === admin.role;
}

function authClient() {
  const env = supabaseEnv();
  if (!env) return null;
  return createClient(env.url, env.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: supabaseFetch },
  });
}

export async function signIn(email: string, password: string): Promise<"ok" | "no" | "unreachable"> {
  const client = authClient();
  if (!client) return "no";
  const clean = email.trim().toLowerCase();
  // Same answer for "not on the list" and "wrong password": tell an attacker nothing.
  let role: AdminRole | null;
  try {
    role = await roleFor(clean);
  } catch {
    return "unreachable";
  }
  if (!role) return "no";
  const { data, error } = await client.auth.signInWithPassword({ email: clean, password });
  // A network failure is not a wrong password: say so, or people reset passwords for nothing.
  if (error && /could not reach|fetch failed|network/i.test(error.message)) return "unreachable";
  if (error || !data.user?.email) return "no";
  setSession(data.user.email.toLowerCase(), role);
  return "ok";
}

/**
 * Gives an email a login. Returns "created" when a new login was made with
 * the password given, or "exists" when that email already had one (this
 * Supabase project is shared, so they may have a login from elsewhere): then
 * their existing password stays as it is and the one typed here is ignored.
 */
export async function createLogin(email: string, password: string): Promise<"created" | "exists" | "failed"> {
  const client = authClient();
  if (!client) return "created"; // dev: nothing to create
  const { error } = await client.auth.admin.createUser({ email, password, email_confirm: true });
  if (!error) return "created";
  if (/already|registered|exists/i.test(error.message)) return "exists";
  return "failed";
}

export function devSignIn(): boolean {
  if (adminMode() !== "dev") return false;
  setSession(DEV_ADMIN, "owner");
  return true;
}

export function signOut() {
  cookies().delete(COOKIE);
}
