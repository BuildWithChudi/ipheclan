import { beforeAll, describe, expect, it } from "vitest";
import type { CommerceRepo } from "@/lib/commerce/repo/types";
import {
  checkIn,
  eventAvailability,
  handleWebhook,
  refundOrder,
  startCheckout,
} from "@/lib/commerce/service";
import { BACKENDS, buyer, makeWorld, paymentFor, seedEvent } from "./harness";

describe.each(BACKENDS)("money paths on $name", ({ make }) => {
  let repo: CommerceRepo;
  beforeAll(async () => {
    repo = await make();
  });

  async function checkout(
    world: ReturnType<typeof makeWorld>,
    ticketId: string,
    name: string,
    quantity = 1
  ) {
    return startCheckout(world.deps, {
      items: [{ productId: ticketId, quantity }],
      customer: buyer(name),
      shipping: null,
      ipHash: null,
    });
  }

  async function deliver(
    world: ReturnType<typeof makeWorld>,
    event: ReturnType<typeof paymentFor>
  ) {
    const { rawBody, headers } = world.provider.buildWebhook(event);
    return handleWebhook(world.deps, rawBody, headers);
  }

  it("lets only one of two racing buyers have the last ticket", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 1 });

    const results = await Promise.all([
      checkout(world, ticket.id, "Ada Racer"),
      checkout(world, ticket.id, "Bola Racer"),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const loser = results.find((r) => !r.ok);
    expect(loser).toMatchObject({ ok: false, error: "out_of_stock" });
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(0);
  });

  it("never sells more than the stock, however many try at once", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 5 });

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => checkout(world, ticket.id, `Crowd ${i}`))
    );

    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect((await repo.getProduct(ticket.id))?.stock).toBe(0);
  });

  it("issues one ticket when the same webhook arrives twice", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 3 });
    const started = await checkout(world, ticket.id, "Chidi Twice");
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;
    const event = paymentFor(order);

    const first = await deliver(world, event);
    const second = await deliver(world, event);

    expect(first).toEqual({ status: 200, outcome: "paid" });
    expect(second).toEqual({ status: 200, outcome: "duplicate" });
    const after = (await repo.getOrder(order.id))!;
    expect(after.status).toBe("paid");
    expect(after.tickets).toHaveLength(1);
    expect(world.paid).toHaveLength(1); // one email, not two
    expect((await repo.getProduct(ticket.id))?.stock).toBe(2);
  });

  it("issues one ticket per unit bought", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 3 });
    const started = await checkout(world, ticket.id, "Dayo Pair", 2);
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;
    expect(order.totalMinor).toBe(5_000_000);

    await deliver(world, paymentFor(order));

    const after = (await repo.getOrder(order.id))!;
    expect(after.tickets).toHaveLength(2);
    expect(new Set(after.tickets.map((t) => t.code)).size).toBe(2);
  });

  it("refuses a webhook that reports the wrong amount", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Efe Short");
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;

    const res = await deliver(world, paymentFor(order, { amountMinor: 100 }));

    expect(res).toEqual({ status: 200, outcome: "amount_mismatch" });
    const after = (await repo.getOrder(order.id))!;
    expect(after.status).toBe("pending");
    expect(after.tickets).toHaveLength(0);
    expect(after.attention).toMatch(/NOT marked paid/);
    expect(world.paid).toHaveLength(0);
  });

  it("refuses a webhook in the wrong currency", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Femi Fx");
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;

    const res = await deliver(world, paymentFor(order, { currency: "USD" }));

    expect(res.outcome).toBe("amount_mismatch");
    expect((await repo.getOrder(order.id))!.status).toBe("pending");
  });

  it("rejects a webhook with a bad signature", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Gbenga Forge");
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;
    const { rawBody } = world.provider.buildWebhook(paymentFor(order));

    const forged = await handleWebhook(
      world.deps,
      rawBody,
      new Headers({ "x-mock-signature": "0".repeat(64) })
    );
    const unsigned = await handleWebhook(world.deps, rawBody, new Headers());

    expect(forged).toEqual({ status: 401, outcome: "bad_signature" });
    expect(unsigned.status).toBe(401);
    expect((await repo.getOrder(order.id))!.status).toBe("pending");
  });

  it("returns the stock when a reservation expires unpaid", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Halima Slow");
    if (!started.ok) throw new Error(started.error);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(0);

    world.advanceMinutes(14);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(0);

    world.advanceMinutes(2);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(1);
    expect((await repo.getOrder(started.orderId))!.status).toBe("expired");

    const next = await checkout(world, ticket.id, "Ife Quick");
    expect(next.ok).toBe(true);
  });

  it("honours a late payment when the stock is still there", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Jide Late");
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;
    world.advanceMinutes(20);
    await repo.expireOrders(world.now().toISOString());

    const res = await deliver(world, paymentFor(order));

    expect(res.outcome).toBe("paid");
    expect((await repo.getOrder(order.id))!.tickets).toHaveLength(1);
    expect((await repo.getProduct(ticket.id))?.stock).toBe(0);
  });

  it("refunds a late payment when someone else got the last ticket", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const slow = await checkout(world, ticket.id, "Kemi Slow");
    if (!slow.ok) throw new Error(slow.error);
    const slowOrder = (await repo.getOrder(slow.orderId))!;

    world.advanceMinutes(16);
    const fast = await checkout(world, ticket.id, "Lanre Fast");
    if (!fast.ok) throw new Error(fast.error);
    await deliver(world, paymentFor((await repo.getOrder(fast.orderId))!));

    const res = await deliver(world, paymentFor(slowOrder));

    expect(res.outcome).toBe("late_refunded");
    expect(world.provider.refunds).toHaveLength(1);
    expect(world.provider.refunds[0].amountMinor).toBe(slowOrder.totalMinor);
    const after = (await repo.getOrder(slowOrder.id))!;
    expect(after.status).toBe("refunded");
    expect(after.tickets).toHaveLength(0);
    expect((await repo.getProduct(ticket.id))?.stock).toBe(0);
  });

  it("refunds an order: money back, ticket void, spot back on sale", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Musa Refund");
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;
    await deliver(world, paymentFor(order));
    const code = (await repo.getOrder(order.id))!.tickets[0].code;

    const res = await refundOrder(world.deps, order.id);

    expect(res.ok).toBe(true);
    expect(world.provider.refunds).toHaveLength(1);
    const after = (await repo.getOrder(order.id))!;
    expect(after.status).toBe("refunded");
    expect(after.tickets[0].status).toBe("void");
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(1);
    expect((await checkIn(world.deps, code, "door")).result).toBe("void");

    // Refunding twice does not pay out twice or add stock twice.
    const again = await refundOrder(world.deps, order.id);
    expect(again).toMatchObject({ ok: false, error: "not_paid" });
    expect(world.provider.refunds).toHaveLength(1);
    expect((await repo.getProduct(ticket.id))?.stock).toBe(1);
  });

  it("will not refund an order that was never paid", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Ngozi Unpaid");
    if (!started.ok) throw new Error(started.error);

    const res = await refundOrder(world.deps, started.orderId);

    expect(res).toMatchObject({ ok: false, error: "not_paid" });
    expect(world.provider.refunds).toHaveLength(0);
  });

  it("checks a ticket in once; the second scan says who and when", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Ola Door");
    if (!started.ok) throw new Error(started.error);
    await deliver(world, paymentFor((await repo.getOrder(started.orderId))!));
    const code = (await repo.getOrder(started.orderId))!.tickets[0].code;

    const first = await checkIn(world.deps, `http://test.local/t/${code}`, "iphe@example.com");
    world.advanceMinutes(5);
    const second = await checkIn(world.deps, code.toLowerCase(), "someone-else@example.com");

    expect(first.result).toBe("ok");
    expect(second.result).toBe("already");
    expect(second.ticket?.holderName).toBe("Ola Door");
    expect(second.ticket?.checkedInBy).toBe("iphe@example.com");
    expect(new Date(second.ticket!.checkedInAt!).getTime()).toBe(
      new Date(first.ticket!.checkedInAt!).getTime()
    );
    expect((await checkIn(world.deps, "NOTAREALCODE", "door")).result).toBe("not_found");
  });

  it("only lets one of two simultaneous scans check a ticket in", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const started = await checkout(world, ticket.id, "Pelumi Double");
    if (!started.ok) throw new Error(started.error);
    await deliver(world, paymentFor((await repo.getOrder(started.orderId))!));
    const code = (await repo.getOrder(started.orderId))!.tickets[0].code;

    const scans = await Promise.all([
      checkIn(world.deps, code, "phone-a"),
      checkIn(world.deps, code, "phone-b"),
    ]);

    expect(scans.map((s) => s.result).sort()).toEqual(["already", "ok"]);
  });

  it("prices on the server and holds add-on sizes separately", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 5, priceMinor: 1_000_000 });
    const tee = await repo.saveProduct({
      kind: "merch",
      slug: `tee-${ticket.slug}`,
      name: "Clan tee",
      description: "",
      priceMinor: 800_000,
      currency: "NGN",
      stock: 0,
      maxPerOrder: 3,
      status: "active",
      eventId: event.id,
      photos: [],
      variants: [
        { name: "M", stock: 1 },
        { name: "L", stock: 4 },
      ],
    });
    const medium = tee.variants.find((v) => v.name === "M")!;

    const order = (items: Parameters<typeof startCheckout>[1]["items"], who: string) =>
      startCheckout(world.deps, { items, customer: buyer(who), shipping: null, ipHash: null });

    const first = await order(
      [
        { productId: ticket.id, quantity: 1 },
        { productId: tee.id, variantId: medium.id, quantity: 1 },
      ],
      "Queen Tee"
    );
    if (!first.ok) throw new Error(first.error);
    expect((await repo.getOrder(first.orderId))!.totalMinor).toBe(1_800_000);

    const second = await order(
      [
        { productId: ticket.id, quantity: 1 },
        { productId: tee.id, variantId: medium.id, quantity: 1 },
      ],
      "Remi Tee"
    );
    expect(second).toMatchObject({ ok: false, error: "out_of_stock" });
    // The failed order took nothing: the ticket it asked for is still there.
    expect((await repo.getProduct(ticket.id))?.stock).toBe(4);

    expect(await order([{ productId: tee.id, variantId: medium.id, quantity: 1 }], "Sade Solo")).toMatchObject({
      ok: false,
      error: "ticket_required",
    });
    expect(await order([{ productId: ticket.id, quantity: 99 }], "Tayo Greedy")).toMatchObject({
      ok: false,
      error: "quantity",
    });
  });

  it("gives a buyer who starts again their own held ticket back", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 1 });
    const first = await checkout(world, ticket.id, "Uche Retry");
    const again = await checkout(world, ticket.id, "Uche Retry");

    expect(first.ok && again.ok).toBe(true);
    if (!first.ok) return;
    expect((await repo.getOrder(first.orderId))!.status).toBe("expired");
    expect((await repo.getProduct(ticket.id))?.stock).toBe(0);
  });

  it("does not sell a draft event or when checkout is closed", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 5 });

    const closed = await startCheckout(
      { ...world.deps, provider: null },
      { items: [{ productId: ticket.id, quantity: 1 }], customer: buyer("Vic Early"), shipping: null, ipHash: null }
    );
    expect(closed).toMatchObject({ ok: false, error: "checkout_closed" });

    await repo.saveEvent({ ...event, status: "draft" });
    expect(await checkout(world, ticket.id, "Wale Draft")).toMatchObject({
      ok: false,
      error: "unavailable",
    });
    expect((await repo.getProduct(ticket.id))?.stock).toBe(5);
  });

  it("keeps waitlisters on the fan list, once each", async () => {
    const { ticket } = await seedEvent(repo, { stock: 0 });
    const customer = buyer(`Waiter ${ticket.slug}`);

    expect(await repo.joinWaitlist({ productId: ticket.id, customer })).toBe("joined");
    expect(await repo.joinWaitlist({ productId: ticket.id, customer })).toBe("already");

    const fans = (await repo.listFans()).filter((f) => f.email === customer.email);
    expect(fans).toHaveLength(1);
    expect(fans[0]).toMatchObject({ source: "waitlist", marketingConsent: true });
  });
});
