import { mockWebhookSecret, paymentProviderName, paystackSecretKey, paystackWebhookSecret, siteUrl } from "../env";
import { PaystackProvider } from "./paystack";
import { MockPaymentProvider } from "./mock";
import type { PaymentProvider } from "./types";

export * from "./types";

/**
 * The live provider, or null when none is configured (checkout is then closed).
 * Register a real provider by adding a case here. See docs/COMMERCE.md.
 */
export function getPaymentProvider(): PaymentProvider | null {
  const name = paymentProviderName();
  switch (name) {
    case "mock":
      return new MockPaymentProvider(mockWebhookSecret(), siteUrl());
    case "paystack": {
      const key = paystackSecretKey();
      if (!key) throw new Error("PAYMENT_PROVIDER is paystack but PAYSTACK_SECRET_KEY is not set");
      return new PaystackProvider(key, fetch, paystackWebhookSecret());
    }
    case "none":
      return null;
    default:
      throw new Error(
        `PAYMENT_PROVIDER is "${name}" but no such provider is registered in src/lib/commerce/payments/index.ts`
      );
  }
}
