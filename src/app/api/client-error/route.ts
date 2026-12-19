import { NextResponse } from "next/server";
import { reportError } from "@/lib/commerce/alerts";

export const dynamic = "force-dynamic";

let windowStart = 0;
let count = 0;

/**
 * The error screens post here so a crash in someone's browser reaches the
 * developer. Takes a short reference and the page path, nothing else, and at
 * most 20 a minute so it cannot be used to flood the alert channel.
 */
export async function POST(request: Request) {
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    count = 0;
  }
  if (++count > 20) return new NextResponse(null, { status: 429 });
  try {
    const body = (await request.json()) as { digest?: unknown; path?: unknown; message?: unknown };
    const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[^\x20-\x7E]/g, "").slice(0, max) : "");
    const path = clean(body.path, 120);
    reportError(`page crashed ${path.split("?")[0] || "(unknown page)"}`, clean(body.message, 300) || "no message", `ref ${clean(body.digest, 40) || "none"}`);
  } catch {
    // Not JSON: ignore.
  }
  return new NextResponse(null, { status: 204 });
}
