import { createHmac, timingSafeEqual } from "node:crypto";
import {
  WebhookSignatureError,
  type CheckoutRequest,
  type PaymentEvent,
  type PaymentProvider,
  type RefundRequest,
} from "./types";

const API = "https://api.paystack.co";
/** Signed with the webhook signing secret (whsec_...). The current scheme. */
export const PAYSTACK_SIGNATURE_HEADER = "paystack-signature";
/** Signed with a full secret key (sk_...). Older accounts only; being retired. */
export const PAYSTACK_LEGACY_SIGNATURE_HEADER = "x-paystack-signature";
const SIGNATURE_WINDOW_S = 300;

type Charge = {
  id?: number | string;
  status?: string;
  reference?: string;
  amount?: number;
  /** What we asked for. `amount` is higher when the buyer is charged the fee. */
  requested_amount?: number;
  currency?: string;
  metadata?: unknown;
};

/** Paystack sends metadata back as an object, or as a JSON string on some channels. */
function orderIdFrom(metadata: unknown): string {
  let m = metadata;
  if (typeof m === "string") {
    try {
      m = JSON.parse(m);
    } catch {
      return "";
    }
  }
  const id = (m as { order_id?: unknown } | null)?.order_id;
  return typeof id === "string" ? id : "";
}

/**
 * The amount to hold against the order. A Paystack account can be set to add
 * its fee on top for the buyer ("customers pay the fees"): then `amount` is
 * the price plus the fee and `requested_amount` is the price we asked for.
 * The order is settled on the price, as long as at least that much was paid.
 * Anything else (a short payment) is reported as it is, and refused upstream.
 */
function settledAmount(charge: Charge): number {
  const paid = Number(charge.amount);
  const asked = Number(charge.requested_amount);
  return Number.isFinite(asked) && asked > 0 && paid >= asked ? asked : paid;
}

function toEvent(charge: Charge, type: PaymentEvent["type"]): PaymentEvent {
  return {
    // One id per Paystack transaction, whether we heard by webhook or by asking.
    id: `paystack_${charge.id ?? charge.reference}`,
    type,
    orderId: orderIdFrom(charge.metadata),
    // Paystack amounts are already in the minor unit (kobo), like ours.
    amountMinor: settledAmount(charge),
    currency: String(charge.currency ?? ""),
    paymentRef: String(charge.reference ?? ""),
  };
}

/**
 * Paystack: card, bank transfer and USSD for buyers in Nigeria.
 *
 * The buyer is sent to Paystack's own page, so no card detail touches this
 * site. Paystack then tells us twice: by webhook (signed with the secret key)
 * and, when the buyer comes back, we ask Paystack directly (`confirm`). Either
 * one is enough, and both are safe to receive.
 */
export class PaystackProvider implements PaymentProvider {
  readonly name = "paystack";

  /**
   * `secretKey` is a restricted key (rk_...) or an older full secret key
   * (sk_...). `webhookSecret` is the webhook signing secret (whsec_...).
   */
  constructor(
    private readonly secretKey: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly webhookSecret: string | null = null,
    private readonly now: () => number = Date.now
  ) {}

  /** True when the notice provably came from Paystack. */
  private signed(rawBody: string, headers: Headers): boolean {
    const current = headers.get(PAYSTACK_SIGNATURE_HEADER);
    if (current && this.webhookSecret) {
      // "t=<unix seconds>,v1=<key id>:<hex>[,v1=...]". One v1 per active secret.
      const parts = current.split(",").map((s) => s.trim());
      const t = parts.find((s) => s.startsWith("t="))?.slice(2) ?? "";
      if (/^\d{9,12}$/.test(t) && Math.abs(this.now() / 1000 - Number(t)) <= SIGNATURE_WINDOW_S) {
        const expected = Buffer.from(
          createHmac("sha512", this.webhookSecret).update(`${t}.${rawBody}`).digest("hex")
        );
        for (const part of parts) {
          if (!part.startsWith("v1=")) continue;
          const given = Buffer.from(part.slice(part.lastIndexOf(":") + 1).toLowerCase());
          if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
        }
      }
    }
    const legacy = headers.get(PAYSTACK_LEGACY_SIGNATURE_HEADER);
    if (legacy && this.secretKey.startsWith("sk_")) {
      const given = Buffer.from(legacy);
      const expected = Buffer.from(signPaystackBody(rawBody, this.secretKey));
      if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
    }
    return false;
  }

  private async call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
    const res = await this.fetcher(`${API}${path}`, {
      method: init?.method ?? "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: {
        authorization: `Bearer ${this.secretKey}`,
        "content-type": "application/json",
      },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
    if (!res.ok || !json?.status || json.data === undefined) {
      // The message is Paystack's own wording. Never log the key.
      throw new Error(`Paystack ${path.split("/")[1]} answered ${res.status}: ${json?.message ?? "no message"}`);
    }
    return json.data;
  }

  async createCheckout(request: CheckoutRequest) {
    // Unique per attempt. Starts with the order number so it is easy to find
    // in the Paystack dashboard and on a bank statement query.
    const reference = `${request.orderNumber}-${Date.now().toString(36)}`;
    const data = await this.call<{ authorization_url: string; reference: string }>("/transaction/initialize", {
      method: "POST",
      body: {
        email: request.customer.email,
        amount: request.amountMinor,
        currency: request.currency,
        reference,
        callback_url: request.returnUrl,
        metadata: {
          order_id: request.orderId,
          order_number: request.orderNumber,
          custom_fields: [
            { display_name: "Order", variable_name: "order_number", value: request.orderNumber },
            { display_name: "Name", variable_name: "customer_name", value: request.customer.name },
            { display_name: "For", variable_name: "description", value: request.description },
          ],
        },
      },
    });
    return { url: data.authorization_url, providerRef: data.reference };
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null> {
    if (this.signed(rawBody, headers)) {
      const body = JSON.parse(rawBody) as { event?: string; data?: Charge };
      // Refunds are recorded when the organiser presses Refund, so the later
      // "refund processed" notice has nothing left to do. Everything else
      // (transfers, disputes, invoices) is not ours to act on.
      if (body.event !== "charge.success" || !body.data) return null;
      return toEvent(body.data, "payment.succeeded");
    }

    // The signature could not be checked (no signing secret set yet, or it was
    // rotated). Do not trust a word of the notice: take only the reference it
    // names and ask Paystack directly. A forged notice therefore changes
    // nothing, and a real one is never lost over a settings slip.
    let reference = "";
    try {
      const body = JSON.parse(rawBody) as { event?: string; data?: { reference?: unknown } };
      if (body.event === "charge.success" && typeof body.data?.reference === "string") reference = body.data.reference;
    } catch {
      // Not JSON: nothing to ask about.
    }
    if (!/^[A-Za-z0-9._=-]{6,100}$/.test(reference)) throw new WebhookSignatureError();
    let event: PaymentEvent | null = null;
    try {
      event = await this.confirm(reference);
    } catch {
      throw new WebhookSignatureError();
    }
    if (!event || event.type !== "payment.succeeded") throw new WebhookSignatureError();
    return event;
  }

  /** Asks Paystack what happened to a checkout. Null while it is still open. */
  async confirm(providerRef: string): Promise<PaymentEvent | null> {
    const data = await this.call<Charge>(`/transaction/verify/${encodeURIComponent(providerRef)}`);
    if (data.status === "success") return toEvent(data, "payment.succeeded");
    if (data.status === "failed") return toEvent(data, "payment.failed");
    return null;
  }

  async refund(request: RefundRequest) {
    const data = await this.call<{ id: number | string }>("/refund", {
      method: "POST",
      body: {
        transaction: request.paymentRef,
        amount: request.amountMinor,
        currency: request.currency,
        merchant_note: request.reason,
      },
    });
    return { refundRef: `paystack_re_${data.id}` };
  }
}

export function signPaystackBody(rawBody: string, secretKey: string) {
  return createHmac("sha512", secretKey).update(rawBody).digest("hex");
}
