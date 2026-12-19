import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { PaystackProvider, signPaystackBody } from "@/lib/commerce/payments/paystack";
import { WebhookSignatureError } from "@/lib/commerce/payments/types";
import type { CommerceRepo } from "@/lib/commerce/repo/types";
import { confirmOnReturn, handleWebhook, refundOrder, startCheckout } from "@/lib/commerce/service";
import type { Deps } from "@/lib/commerce/service";
import { BACKENDS, START, buyer, seedEvent } from "./harness";

const KEY = "rk_test_not_a_real_key";
const WHSEC = "whsec_not_a_real_secret";
const NOW = 1_800_000_000_000;
const sign = (rawBody: string, secret = WHSEC, t = NOW / 1000) =>
  `t=${t},v1=whk_test:${createHmac("sha512", secret).update(`${t}.${rawBody}`).digest("hex")}`;

/** A stand-in for api.paystack.co that remembers every checkout it opened. */
function fakePaystack() {
  const charges = new Map<string, { id: number; status: string; amount: number; currency: string; metadata: unknown }>();
  const calls: { url: string; method: string; body: Record<string, unknown> | null; auth: string }[] = [];
  let nextId = 1000;
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ url, method: init?.method ?? "GET", body, auth: String((init?.headers as Record<string, string>).authorization) });
    const ok = (data: unknown) => new Response(JSON.stringify({ status: true, message: "ok", data }), { status: 200 });
    if (url.endsWith("/transaction/initialize")) {
      const ref = String(body!.reference);
      charges.set(ref, { id: nextId++, status: "abandoned", amount: Number(body!.amount), currency: String(body!.currency), metadata: body!.metadata });
      return ok({ authorization_url: `https://checkout.paystack.com/${ref}`, access_code: "ac", reference: ref });
    }
    if (url.includes("/transaction/verify/")) {
      const ref = decodeURIComponent(url.split("/transaction/verify/")[1]);
      const c = charges.get(ref);
      if (!c) return new Response(JSON.stringify({ status: false, message: "Transaction reference not found" }), { status: 400 });
      return ok({ ...c, reference: ref });
    }
    if (url.endsWith("/refund")) return ok({ id: 77, transaction: body!.transaction });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  return {
    fetcher,
    calls,
    charges,
    pay(ref: string, over: Partial<{ amount: number; currency: string; status: string }> = {}) {
      Object.assign(charges.get(ref)!, { status: "success", ...over });
    },
    webhook(ref: string, event = "charge.success") {
      const c = charges.get(ref)!;
      const rawBody = JSON.stringify({ event, data: { ...c, reference: ref } });
      return { rawBody, headers: new Headers({ "paystack-signature": sign(rawBody) }) };
    },
  };
}

describe("Paystack provider", () => {
  it("opens a checkout in kobo with our order id attached, and never puts the key in the body", async () => {
    const api = fakePaystack();
    const provider = new PaystackProvider(KEY, api.fetcher, WHSEC, () => NOW);
    const session = await provider.createCheckout({
      orderId: "11111111-1111-4111-8111-111111111111",
      orderNumber: "IPH-7K3Q9D",
      amountMinor: 1_000_000,
      currency: "NGN",
      description: "Meet & Greet Lagos",
      customer: { email: "ada@example.com", name: "Ada Obi", phone: "" },
      returnUrl: "https://x.test/o/1",
      expiresAt: START.toISOString(),
    });
    const call = api.calls[0];
    expect(call.auth).toBe(`Bearer ${KEY}`);
    expect(call.body).toMatchObject({ amount: 1_000_000, currency: "NGN", email: "ada@example.com", callback_url: "https://x.test/o/1" });
    expect(JSON.stringify(call.body)).not.toContain(KEY);
    expect(session.providerRef).toMatch(/^IPH-7K3Q9D-/);
    expect(session.url).toContain("checkout.paystack.com");
  });

  it("accepts only a correctly signed webhook, and only acts on a successful charge", async () => {
    const api = fakePaystack();
    const provider = new PaystackProvider(KEY, api.fetcher, WHSEC, () => NOW);
    const { providerRef } = await provider.createCheckout({
      orderId: "22222222-2222-4222-8222-222222222222",
      orderNumber: "IPH-AAAAAA",
      amountMinor: 500_000,
      currency: "NGN",
      description: "x",
      customer: { email: "b@example.com", name: "B", phone: "" },
      returnUrl: "https://x.test/o/2",
      expiresAt: START.toISOString(),
    });
    const good = api.webhook(providerRef);
    expect(await provider.verifyWebhook(good.rawBody, good.headers)).toMatchObject({
      type: "payment.succeeded",
      orderId: "22222222-2222-4222-8222-222222222222",
      amountMinor: 500_000,
      currency: "NGN",
      paymentRef: providerRef,
    });
    const other = api.webhook(providerRef, "transfer.success");
    expect(await provider.verifyWebhook(other.rawBody, other.headers)).toBeNull();

    // Nobody has paid yet. Anything that fails the signature is refused:
    const tampered = good.rawBody.replace("500000", "500001");
    await expect(provider.verifyWebhook(tampered, good.headers)).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(provider.verifyWebhook(good.rawBody, new Headers())).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(
      provider.verifyWebhook(good.rawBody, new Headers({ "paystack-signature": sign(good.rawBody, "whsec_someone_else") }))
    ).rejects.toBeInstanceOf(WebhookSignatureError);
    // Correctly signed, but six minutes old (a replay).
    await expect(
      provider.verifyWebhook(good.rawBody, new Headers({ "paystack-signature": sign(good.rawBody, WHSEC, NOW / 1000 - 360) }))
    ).rejects.toBeInstanceOf(WebhookSignatureError);
    await expect(provider.verifyWebhook("not json", new Headers())).rejects.toBeInstanceOf(WebhookSignatureError);
  });

  it("an unsigned notice is never believed: Paystack is asked, and its answer is what counts", async () => {
    const api = fakePaystack();
    // No signing secret configured at all.
    const provider = new PaystackProvider(KEY, api.fetcher, null, () => NOW);
    const { providerRef } = await provider.createCheckout({
      orderId: "33333333-3333-4333-8333-333333333333",
      orderNumber: "IPH-BBBBBB",
      amountMinor: 500_000,
      currency: "NGN",
      description: "x",
      customer: { email: "c@example.com", name: "C", phone: "" },
      returnUrl: "https://x.test/o/3",
      expiresAt: START.toISOString(),
    });
    // A forger claims a payment for a different order and amount.
    const forged = JSON.stringify({
      event: "charge.success",
      data: { id: 1, reference: providerRef, amount: 1, currency: "NGN", metadata: { order_id: "someone-elses-order" } },
    });
    await expect(provider.verifyWebhook(forged, new Headers())).rejects.toBeInstanceOf(WebhookSignatureError);
    api.pay(providerRef);
    expect(await provider.verifyWebhook(forged, new Headers())).toMatchObject({
      type: "payment.succeeded",
      orderId: "33333333-3333-4333-8333-333333333333",
      amountMinor: 500_000,
    });
  });

  it("still accepts the older header on an account that has a full secret key", async () => {
    const provider = new PaystackProvider("sk_test_old_style", fakePaystack().fetcher, null, () => NOW);
    const rawBody = JSON.stringify({ event: "charge.success", data: { id: 9, reference: "ref-123456", amount: 100, currency: "NGN", metadata: { order_id: "o" } } });
    const e = await provider.verifyWebhook(rawBody, new Headers({ "x-paystack-signature": signPaystackBody(rawBody, "sk_test_old_style") }));
    expect(e?.paymentRef).toBe("ref-123456");
  });

  it("reads metadata that comes back as a string", async () => {
    const provider = new PaystackProvider(KEY, fakePaystack().fetcher, WHSEC, () => NOW);
    const rawBody = JSON.stringify({
      event: "charge.success",
      data: { id: 5, reference: "r", amount: 100, currency: "NGN", metadata: JSON.stringify({ order_id: "abc" }) },
    });
    const e = await provider.verifyWebhook(rawBody, new Headers({ "paystack-signature": sign(rawBody) }));
    expect(e?.orderId).toBe("abc");
  });
});

describe.each(BACKENDS)("Paystack end to end on $name", ({ make }) => {
  let repo: CommerceRepo;
  beforeAll(async () => {
    repo = await make();
  });

  function world() {
    const api = fakePaystack();
    let now = START;
    const paid: string[] = [];
    const deps: Deps = {
      repo,
      provider: new PaystackProvider(KEY, api.fetcher, WHSEC, () => NOW),
      siteUrl: "http://test.local",
      onPaid: async (o) => {
        paid.push(o.id);
      },
      now: () => now,
    };
    return { api, deps, paid, advance: (min: number) => (now = new Date(now.getTime() + min * 60_000)) };
  }
  const buy = (deps: Deps, ticketId: string, name: string) =>
    startCheckout(deps, { items: [{ productId: ticketId, quantity: 1 }], customer: buyer(name), shipping: null, ipHash: null });

  it("the buyer comes back before the webhook: one ticket, and the late webhook changes nothing", async () => {
    const w = world();
    const { ticket } = await seedEvent(repo, { stock: 2 });
    const started = await buy(w.deps, ticket.id, "Return First");
    if (!started.ok) throw new Error(started.error);
    const ref = (await repo.getOrder(started.orderId))!.providerRef!;

    // Back on the order page but has not paid yet: still waiting.
    await confirmOnReturn(w.deps, started.orderId);
    expect((await repo.getOrder(started.orderId))!.status).toBe("pending");

    w.api.pay(ref);
    w.advance(1);
    await confirmOnReturn(w.deps, started.orderId);
    const order = (await repo.getOrder(started.orderId))!;
    expect(order.status).toBe("paid");
    expect(order.tickets).toHaveLength(1);
    expect(order.paymentRef).toBe(ref);

    const hook = w.api.webhook(ref);
    expect(await handleWebhook(w.deps, hook.rawBody, hook.headers)).toEqual({ status: 200, outcome: "duplicate" });
    w.advance(1);
    await confirmOnReturn(w.deps, started.orderId);
    expect((await repo.getOrder(started.orderId))!.tickets).toHaveLength(1);
    expect(w.paid).toHaveLength(1);
  });

  it("the webhook comes first: paid, and a refund goes to Paystack by reference", async () => {
    const w = world();
    const { ticket } = await seedEvent(repo, { stock: 2 });
    const started = await buy(w.deps, ticket.id, "Hook First");
    if (!started.ok) throw new Error(started.error);
    const ref = (await repo.getOrder(started.orderId))!.providerRef!;
    w.api.pay(ref);
    const hook = w.api.webhook(ref);
    expect(await handleWebhook(w.deps, hook.rawBody, hook.headers)).toEqual({ status: 200, outcome: "paid" });

    const refund = await refundOrder(w.deps, started.orderId);
    expect(refund.ok).toBe(true);
    const call = w.api.calls.find((c) => c.url.endsWith("/refund"))!;
    expect(call.body).toMatchObject({ transaction: ref, amount: 2_500_000, currency: "NGN" });
    expect((await repo.getOrder(started.orderId))!.status).toBe("refunded");
  });

  it("buyer charged the fee on top: settled on the ticket price, one ticket", async () => {
    const w = world();
    const { ticket } = await seedEvent(repo, { stock: 2 });
    const started = await buy(w.deps, ticket.id, "Fee On Top");
    if (!started.ok) throw new Error(started.error);
    const ref = (await repo.getOrder(started.orderId))!.providerRef!;
    // Paystack added its fee: the buyer paid more than we asked for.
    Object.assign(w.api.charges.get(ref)!, { status: "success", amount: 2_537_500, requested_amount: 2_500_000 });
    await confirmOnReturn(w.deps, started.orderId);
    const order = (await repo.getOrder(started.orderId))!;
    expect(order.status).toBe("paid");
    expect(order.tickets).toHaveLength(1);
    const hook = w.api.webhook(ref);
    expect(await handleWebhook(w.deps, hook.rawBody, hook.headers)).toEqual({ status: 200, outcome: "duplicate" });
  });

  it("a short payment is still refused even when Paystack names what was asked", async () => {
    const w = world();
    const { ticket } = await seedEvent(repo, { stock: 2 });
    const started = await buy(w.deps, ticket.id, "Short With Asked");
    if (!started.ok) throw new Error(started.error);
    const ref = (await repo.getOrder(started.orderId))!.providerRef!;
    Object.assign(w.api.charges.get(ref)!, { status: "success", amount: 100, requested_amount: 2_500_000 });
    await confirmOnReturn(w.deps, started.orderId);
    expect((await repo.getOrder(started.orderId))!.tickets).toHaveLength(0);
  });

  it("does not issue a ticket when Paystack reports a different amount", async () => {
    const w = world();
    const { ticket } = await seedEvent(repo, { stock: 2 });
    const started = await buy(w.deps, ticket.id, "Short Pay");
    if (!started.ok) throw new Error(started.error);
    const ref = (await repo.getOrder(started.orderId))!.providerRef!;
    w.api.pay(ref, { amount: 100 });
    await confirmOnReturn(w.deps, started.orderId);
    const order = (await repo.getOrder(started.orderId))!;
    expect(order.status).toBe("pending");
    expect(order.tickets).toHaveLength(0);
  });

  it("a Paystack outage on return leaves the order waiting and the page working", async () => {
    const w = world();
    const { ticket } = await seedEvent(repo, { stock: 2 });
    const started = await buy(w.deps, ticket.id, "Outage Case");
    if (!started.ok) throw new Error(started.error);
    const down: Deps = {
      ...w.deps,
      provider: new PaystackProvider(KEY, (async () => {
        throw new Error("network down");
      }) as typeof fetch),
    };
    await expect(confirmOnReturn(down, started.orderId)).resolves.toBeUndefined();
    expect((await repo.getOrder(started.orderId))!.status).toBe("pending");
  });
});
