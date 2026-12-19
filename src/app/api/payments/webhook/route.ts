import { reportError } from "@/lib/commerce/alerts";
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
    if (outcome !== "paid" && outcome !== "duplicate" && outcome !== "ignored" && outcome !== "refunded") {
      // Money moved (or someone knocked) and it did not end as a clean sale:
      // wrong amount, paid after the hold ran out, unknown order, bad signature.
      reportError("payment notice needs a look", outcome);
    }
    return NextResponse.json({ outcome }, { status });
  } catch (err) {
    // 500 tells the provider to try again later. Handling is idempotent.
    reportError("payment notice failed", err);
    return NextResponse.json({ outcome: "error" }, { status: 500 });
  }
}
