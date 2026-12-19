import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  WebhookSignatureError,
  type CheckoutRequest,
  type PaymentEvent,
  type PaymentProvider,
  type RefundRequest,
} from "./types";

export const MOCK_SIGNATURE_HEADER = "x-mock-signature";

export function signMockBody(rawBody: string, secret: string) {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

/**
 * A stand-in provider for development. "Paying" happens on /mock-pay/[order],
 * which posts a signed webhook to the real webhook route, so the whole path
 * (signature check, amount check, idempotency) is exercised. Takes no money.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock";
  readonly refunds: RefundRequest[] = [];

  constructor(
    private readonly secret: string,
    private readonly baseUrl: string
  ) {}

  async createCheckout(request: CheckoutRequest) {
    return {
      url: `${this.baseUrl}/mock-pay/${request.orderId}`,
      providerRef: `mock_cs_${request.orderId}`,
    };
  }

  async verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null> {
    const given = headers.get(MOCK_SIGNATURE_HEADER) ?? "";
    const expected = signMockBody(rawBody, this.secret);
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new WebhookSignatureError();
    }
    const body = JSON.parse(rawBody) as Partial<PaymentEvent>;
    if (
      body.type !== "payment.succeeded" &&
      body.type !== "payment.failed" &&
      body.type !== "refund.succeeded"
    ) {
      return null;
    }
    return {
      id: String(body.id),
      type: body.type,
      orderId: String(body.orderId),
      amountMinor: Number(body.amountMinor),
      currency: String(body.currency),
      paymentRef: String(body.paymentRef),
    };
  }

  async refund(request: RefundRequest) {
    this.refunds.push(request);
    return { refundRef: `mock_re_${randomUUID()}` };
  }

  /** Builds the body and headers a real provider would send. */
  buildWebhook(event: PaymentEvent) {
    const rawBody = JSON.stringify(event);
    return {
      rawBody,
      headers: new Headers({
        "content-type": "application/json",
        [MOCK_SIGNATURE_HEADER]: signMockBody(rawBody, this.secret),
      }),
    };
  }
}
