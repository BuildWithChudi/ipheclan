import { NextResponse } from "next/server";
import { adminMode } from "@/lib/commerce/auth";
import { isProduction, paymentProviderName, resendEnv, supabaseEnv } from "@/lib/commerce/env";
import { getRepo } from "@/lib/commerce/repo";
import { SCHEMA_VERSION } from "@/lib/commerce/repo/types";

export const dynamic = "force-dynamic";

/**
 * Says whether the site can reach its database, and why not when it can't.
 * Development only: on a production build it answers 404. It never returns a
 * key, only the database host and the names of what is configured.
 */
export async function GET() {
  if (isProduction()) return new NextResponse(null, { status: 404 });
  const out: Record<string, unknown> = {
    adminMode: adminMode(),
    payments: paymentProviderName(),
    email: resendEnv() ? "configured" : "not configured",
  };
  try {
    const env = supabaseEnv();
    out.database = env ? new URL(env.url).host : "none (practice mode)";
    const repo = await getRepo();
    out.store = repo.kind;
    const [events, team] = await Promise.all([repo.listEvents(), repo.listTeam()]);
    out.ok = true;
    out.events = events.length;
    out.team = team.length;
    out.schema = `${await repo.schemaVersion()} of ${SCHEMA_VERSION}`;
  } catch (err) {
    out.ok = false;
    out.error = (err as Error).message;
  }
  return NextResponse.json(out, { status: out.ok ? 200 : 500, headers: { "Cache-Control": "no-store" } });
}
