import { NextResponse } from "next/server";
import { getDeps } from "@/lib/commerce/app";
import { handleWebhook } from "@/lib/commerce/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The one webhook endpoint, whichever payment provider is live. Point the
 * provider's dashboard at  https://ipheclan.com/api/payments/webhook
 *
 * The signature is checked against the raw body, so the body is read as text
 * and never re-serialised first.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();
  try {
    const deps = await getDeps();
    const { status, outcome } = await handleWebhook(deps, rawBody, request.headers);
    if (outcome !== "paid" && outcome !== "duplicate") {
      console.log(`[commerce] webhook: ${outcome}`);
    }
    return NextResponse.json({ outcome }, { status });
  } catch (err) {
    // 500 tells the provider to try again later. Handling is idempotent.
    console.error("[commerce] webhook failed", err);
    return NextResponse.json({ outcome: "error" }, { status: 500 });
  }
}
