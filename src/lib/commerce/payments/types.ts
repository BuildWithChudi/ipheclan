// The whole contract between this app and whoever moves the money.
//
// To add a real provider: write one file in this folder that implements
// PaymentProvider, register it in ./index.ts, and set PAYMENT_PROVIDER.
// Nothing else in the codebase knows or cares which provider is live.

export type CheckoutRequest = {
  orderId: string;
  /** Human-readable order number, e.g. IPH-7K3Q9D. Good for statements. */
  orderNumber: string;
  amountMinor: number;
  currency: string;
  description: string;
  customer: { email: string; name: string; phone: string };
  /** Where the provider sends the buyer afterwards, paid or not. */
  returnUrl: string;
  /** The stock hold ends here. Ask the provider to stop taking payment then. */
  expiresAt: string;
};

export type CheckoutSession = {
  /** Send the buyer's browser here to pay. */
  url: string;
  /** The provider's id for this checkout. Stored on the order. */
  providerRef: string;
};

export type PaymentEvent = {
  /** The provider's id for this event. Used for the audit log. */
  id: string;
  type: "payment.succeeded" | "payment.failed" | "refund.succeeded";
  /** Our order id, as passed to createCheckout. */
  orderId: string;
  /** What the provider says actually moved, in minor units. */
  amountMinor: number;
  currency: string;
  /** The provider's id for the payment. Needed later to refund it. */
  paymentRef: string;
};

export type RefundRequest = {
  orderId: string;
  paymentRef: string;
  amountMinor: number;
  currency: string;
  reason: string;
};

export class WebhookSignatureError extends Error {
  constructor(message = "Webhook signature check failed") {
    super(message);
    this.name = "WebhookSignatureError";
  }
}

export interface PaymentProvider {
  readonly name: string;

  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;

  /**
   * Checks the signature against the RAW request body and returns the event.
   * Throws WebhookSignatureError if the signature is missing or wrong.
   * Returns null for genuine events this app does not act on.
   */
  verifyWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent | null>;

  refund(request: RefundRequest): Promise<{ refundRef: string }>;

  /**
   * Optional. Asks the provider directly what happened to a checkout, by the
   * `providerRef` createCheckout returned. Used when the buyer lands back on
   * the order page, so a slow or lost webhook never leaves a paid buyer
   * staring at "waiting". Returns null while the payment is still open.
   */
  confirm?(providerRef: string): Promise<PaymentEvent | null>;
}
