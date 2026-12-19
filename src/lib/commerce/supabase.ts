import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

export const PRODUCT_BUCKET = "ipheclan-products";

/**
 * A server-side Supabase client using the service-role key. Never import this
 * from a client component. Returns null when Supabase is not configured.
 */
/**
 * fetch for every Supabase call: never cached (Next 14 caches fetch() by
 * default, POST included), and a network failure is reported with the host
 * and the reason instead of the bare "fetch failed".
 */
export async function supabaseFetch(input: RequestInfo | URL, init?: RequestInit) {
  try {
    return await fetch(input, { ...init, cache: "no-store" });
  } catch (err) {
    const cause = (err as { cause?: { code?: string; message?: string } }).cause;
    let host = "the address in SUPABASE_URL";
    try {
      host = new URL(input instanceof Request ? input.url : String(input)).host;
    } catch {
      // keep the generic wording
    }
    throw new Error(
      `could not reach Supabase at ${host} (${cause?.code ?? cause?.message ?? "network error"}). ` +
        "Check SUPABASE_URL in .env.local, that the project is not paused, and your connection."
    );
  }
}

export function serviceClient() {
  const env = supabaseEnv();
  if (!env) return null;
  return createClient(env.url, env.serviceKey, {
    db: { schema: "ipheclan" },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: supabaseFetch },
  });
}
