import { createHmac, timingSafeEqual } from "node:crypto";
import {
  WebhookSignatureError,
  type CheckoutRequest,
  type PaymentEvent,
  type PaymentProvider,
  type RefundRequest,
} from "./types";

const API = "https://api.paystack.co";
export const PAYSTACK_SIGNATURE_HEADER = "x-paystack-signature";

type Charge = {
  id?: number | string;
  status?: string;
  reference?: string;
  amount?: number;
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

function toEvent(charge: Charge, type: PaymentEvent["type"]): PaymentEvent {
  return {
    // One id per Paystack transaction, whether we heard by webhook or by asking.
    id: `paystack_${charge.id ?? charge.reference}`,
    type,
    orderId: orderIdFrom(charge.metadata),
    // Paystack amounts are already in the minor unit (kobo), like ours.
    amountMinor: Number(charge.amount),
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

  constructor(
    private readonly secretKey: string,
    private readonly fetcher: typeof fetch = fetch
  ) {}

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
    const given = Buffer.from(headers.get(PAYSTACK_SIGNATURE_HEADER) ?? "");
    const expected = Buffer.from(signPaystackBody(rawBody, this.secretKey));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new WebhookSignatureError();
    }
    const body = JSON.parse(rawBody) as { event?: string; data?: Charge };
    // Refunds are recorded when the organiser presses Refund, so the later
    // "refund processed" notice has nothing left to do. Everything else
    // (transfers, disputes, invoices) is not ours to act on.
    if (body.event !== "charge.success" || !body.data) return null;
    return toEvent(body.data, "payment.succeeded");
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
