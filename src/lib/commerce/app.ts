import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { sendOrderEmail } from "./email";
import { appSecret, mockWebhookSecret, paymentProviderName, siteUrl } from "./env";
import { getPaymentProvider } from "./payments";
import { MockPaymentProvider } from "./payments/mock";
import { getRepo } from "./repo";
import type { Deps } from "./service";

/**
 * The public origin for links. SITE_URL when set (always set it in
 * production); otherwise whatever host this request came in on, so local
 * development works on any port.
 */
export function requestOrigin(): string {
  if (process.env.SITE_URL) return siteUrl();
  try {
    const h = headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
  } catch {
    // not in a request
  }
  return siteUrl();
}

/** Wires the service to the real repo, provider and email for this request. */
export async function getDeps(): Promise<Deps> {
  const repo = await getRepo();
  const origin = requestOrigin();
  const provider =
    paymentProviderName() === "mock"
      ? new MockPaymentProvider(mockWebhookSecret(), origin)
      : getPaymentProvider();
  return {
    repo,
    provider,
    siteUrl: origin,
    onPaid: async (order) => {
      const event = order.eventId ? await repo.getEvent(order.eventId) : null;
      await sendOrderEmail(order, event, origin, {
        feeNote:
          paymentProviderName() === "paystack" && order.totalMinor > 0
            ? "Paid through Paystack. If your bank shows a little more, that is Paystack\u2019s processing fee."
            : null,
      });
    },
  };
}

export const checkoutOpen = () => paymentProviderName() !== "none";

/** The payment company's name as buyers know it, for the line under Pay. */
export function paymentLabel(): string {
  const name = paymentProviderName();
  if (name === "mock") return "the test checkout (no money moves)";
  if (name === "none") return "our payment partner";
  if (name === "paystack") return "Paystack (card, bank transfer or USSD)";
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** A salted hash, so we can spot one connection hoarding holds without storing IPs. */
export function requestIpHash(): string | null {
  try {
    const h = headers();
    const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip");
    if (!ip) return null;
    return createHash("sha256").update(`${appSecret()}:${ip}`).digest("hex").slice(0, 32);
  } catch {
    return null;
  }
}
