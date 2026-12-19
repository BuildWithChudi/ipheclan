"use server";

import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { requestOrigin } from "@/lib/commerce/app";
import { mockWebhookSecret, paymentProviderName } from "@/lib/commerce/env";
import { MockPaymentProvider } from "@/lib/commerce/payments/mock";
import type { PaymentEvent } from "@/lib/commerce/payments/types";
import { getRepo } from "@/lib/commerce/repo";

/**
 * Plays the part of the payment provider: posts a signed webhook to the real
 * webhook route, exactly as a provider would, then returns the buyer.
 */
export async function mockPayAction(form: FormData) {
  if (paymentProviderName() !== "mock") notFound();
  const orderId = String(form.get("orderId"));
  const scenario = String(form.get("scenario"));
  const repo = await getRepo();
  const order = await repo.getOrder(orderId);
  if (!order) notFound();

  const origin = requestOrigin();
  const provider = new MockPaymentProvider(mockWebhookSecret(), origin);
  const event: PaymentEvent = {
    id: `mock_evt_${randomUUID()}`,
    type: scenario === "fail" ? "payment.failed" : "payment.succeeded",
    orderId: order.id,
    amountMinor: scenario === "wrong" ? Math.max(100, order.totalMinor - 100_000) : order.totalMinor,
    currency: order.currency,
    paymentRef: `mock_pay_${order.number}`,
  };
  const { rawBody, headers } = provider.buildWebhook(event);
  const send = () =>
    fetch(`${origin}/api/payments/webhook`, { method: "POST", headers, body: rawBody, cache: "no-store" });

  await send();
  if (scenario === "twice") await send();

  redirect(`/o/${order.id}`);
}
