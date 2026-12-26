import { beforeAll, describe, expect, it, vi } from "vitest";
import { isGuestOrderNumber } from "@/lib/commerce/codes";
import { buildOrderEmail } from "@/lib/commerce/email";
import type { CommerceRepo } from "@/lib/commerce/repo/types";
import {
  checkIn,
  eventAvailability,
  GUEST_MAX,
  handleWebhook,
  issueGuestTickets,
  refundOrder,
  startCheckout,
} from "@/lib/commerce/service";
import { BACKENDS, buyer, makeWorld, paymentFor, seedEvent } from "./harness";

describe.each(BACKENDS)("guest tickets on $name", ({ make }) => {
  let repo: CommerceRepo;
  beforeAll(async () => {
    repo = await make();
  });

  const give = (world: ReturnType<typeof makeWorld>, eventId: string, quantity = 1, name = "Winner One") =>
    issueGuestTickets(world.deps, {
      eventId,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      quantity,
      issuedBy: "owner@example.com",
    });

  it("issues working tickets for nothing, takes the spots, emails once and never calls the payment company", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 10 });
    const charge = vi.spyOn(world.provider, "createCheckout");

    const res = await give(world, event.id, 3);
    if (!res.ok) throw new Error(res.error);

    expect(res.order.status).toBe("paid");
    expect(res.order.totalMinor).toBe(0);
    expect(isGuestOrderNumber(res.order.number)).toBe(true);
    expect(res.order.paymentRef).toBe("guest:owner@example.com");
    expect(res.order.tickets).toHaveLength(3);
    expect(new Set(res.order.tickets.map((t) => t.code)).size).toBe(3);
    expect(res.order.customer.marketingConsent).toBe(false);
    expect(res.emailed).toBe(true);
    expect(world.paid.map((o) => o.id)).toEqual([res.order.id]);
    expect(charge).not.toHaveBeenCalled();
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(7);

    // At the door it is a ticket like any other: in once, refused the second time.
    const first = await checkIn(world.deps, res.order.tickets[0].code, "door@example.com");
    expect(first.result).toBe("ok");
    const again = await checkIn(world.deps, res.order.tickets[0].code, "door@example.com");
    expect(again.result).toBe("already");
  });

  it("cannot oversell the room: refuses when too few spots are left and issues nothing", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 2 });

    expect(await give(world, event.id, 3)).toEqual({ ok: false, error: "out_of_stock" });
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(2);
    expect(world.paid).toHaveLength(0);

    const ok = await give(world, event.id, 2);
    expect(ok.ok).toBe(true);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(0);
    expect(await give(world, event.id, 1, "Winner Two")).toEqual({ ok: false, error: "out_of_stock" });
  });

  it("shares the room fairly with buyers: a guest ticket and a sale cannot both take the last spot", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 1 });
    const [guest, sale] = await Promise.all([
      give(world, event.id, 1),
      startCheckout(world.deps, { items: [{ productId: ticket.id, quantity: 1 }], customer: buyer("Paying Buyer"), shipping: null, ipHash: null }),
    ]);
    expect([guest.ok, sale.ok].filter(Boolean)).toHaveLength(1);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(0);
  });

  it("cancels without touching the payment company: tickets stop working and the spots come back", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 5 });
    const refund = vi.spyOn(world.provider, "refund");
    const res = await give(world, event.id, 2);
    if (!res.ok) throw new Error(res.error);

    const cancelled = await refundOrder(world.deps, res.order.id);
    expect(cancelled.ok).toBe(true);
    expect(refund).not.toHaveBeenCalled();
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(5);
    const scan = await checkIn(world.deps, res.order.tickets[0].code, "door@example.com");
    expect(scan.result).not.toBe("ok");
    // Cancelling twice changes nothing.
    expect((await refundOrder(world.deps, res.order.id)).ok).toBe(false);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(5);
  });

  it("still cancels with no payment company connected at all", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 3 });
    const res = await give(world, event.id, 1);
    if (!res.ok) throw new Error(res.error);
    expect((await refundOrder({ ...world.deps, provider: null }, res.order.id)).ok).toBe(true);
  });

  it("a real sale never takes the free path: refunding it still sends the money back", async () => {
    const world = makeWorld(repo);
    const { ticket } = await seedEvent(repo, { stock: 3 });
    const refund = vi.spyOn(world.provider, "refund");
    const started = await startCheckout(world.deps, { items: [{ productId: ticket.id, quantity: 1 }], customer: buyer("Real Buyer"), shipping: null, ipHash: null });
    if (!started.ok) throw new Error(started.error);
    const order = (await repo.getOrder(started.orderId))!;
    expect(isGuestOrderNumber(order.number)).toBe(false);
    const { rawBody, headers } = world.provider.buildWebhook(paymentFor(order));
    await handleWebhook(world.deps, rawBody, headers);
    expect((await refundOrder(world.deps, order.id)).ok).toBe(true);
    expect(refund).toHaveBeenCalledTimes(1);
  });

  it("refuses bad quantities, drafts, unknown events and events that have passed", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 50 });
    for (const q of [0, -1, 1.5, GUEST_MAX + 1, Number.NaN]) {
      expect(await give(world, event.id, q)).toEqual({ ok: false, error: "bad_quantity" });
    }
    expect(await give(world, "00000000-0000-0000-0000-000000000000", 1)).toEqual({ ok: false, error: "no_event" });
    await repo.saveEvent({ ...event, status: "draft" });
    expect(await give(world, event.id, 1)).toEqual({ ok: false, error: "no_event" });
    await repo.saveEvent({ ...event, status: "published" });
    world.advanceMinutes(7 * 24 * 60 + 60); // an hour into the event: still allowed
    expect((await give(world, event.id, 1, "Late Guest")).ok).toBe(true);
    world.advanceMinutes(24 * 60); // the next day
    expect(await give(world, event.id, 1, "Too Late")).toEqual({ ok: false, error: "event_over" });
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(49);
  });

  it("still issues the tickets when the email fails, and says so", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 3 });
    const noisy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await issueGuestTickets(
      { ...world.deps, onPaid: async () => { throw new Error("mail down"); } },
      { eventId: event.id, name: "No Mail", email: "no.mail@example.com", quantity: 1, issuedBy: "owner@example.com" }
    );
    noisy.mockRestore();
    expect(res).toMatchObject({ ok: true, emailed: false });
    if (res.ok) expect(res.order.tickets).toHaveLength(1);
  });

  it("does not disturb someone who is in the middle of paying", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 4 });
    const started = await startCheckout(world.deps, { items: [{ productId: ticket.id, quantity: 1 }], customer: buyer("Mid Payment"), shipping: null, ipHash: null });
    if (!started.ok) throw new Error(started.error);
    await give(world, event.id, 1, "Someone Else");
    expect((await repo.getOrder(started.orderId))!.status).toBe("pending");
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(2);
  });

  it("emails a guest ticket with a QR and no prices", async () => {
    const world = makeWorld(repo);
    const { event } = await seedEvent(repo, { stock: 3 });
    const res = await give(world, event.id, 2);
    if (!res.ok) throw new Error(res.error);
    const mail = buildOrderEmail(res.order, event, "https://ipheclan.test", { qr: "attached" });
    expect(mail.html).toContain("These are guest tickets from Iphe Clan. There is nothing to pay.");
    expect(mail.html).not.toMatch(/₦|NGN|Receipt|Total/);
    expect(mail.text).not.toMatch(/₦|NGN|Total/);
    expect(mail.html).toContain("Ticket 2 of 2");
    for (const t of res.order.tickets) expect(mail.html).toContain(`https://ipheclan.test/t/${t.code}`);
  });
});

describe.each(BACKENDS)("several tickets in one order on $name", ({ make }) => {
  let repo: CommerceRepo;
  beforeAll(async () => {
    repo = await make();
  });

  it("gives one working ticket per unit, each scanning once, and holds to the per-order limit", async () => {
    const world = makeWorld(repo);
    const { event, ticket } = await seedEvent(repo, { stock: 10, maxPerOrder: 4 });
    const buy = (quantity: number, name: string) =>
      startCheckout(world.deps, { items: [{ productId: ticket.id, quantity }], customer: buyer(name), shipping: null, ipHash: null });

    const over = await buy(5, "Greedy Buyer");
    expect(over.ok).toBe(false);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(10);

    const started = await buy(4, "Group Buyer");
    if (!started.ok) throw new Error(started.error);
    const pending = (await repo.getOrder(started.orderId))!;
    expect(pending.totalMinor).toBe(4 * ticket.priceMinor);
    const { rawBody, headers } = world.provider.buildWebhook(paymentFor(pending));
    await handleWebhook(world.deps, rawBody, headers);

    const order = (await repo.getOrder(started.orderId))!;
    expect(order.tickets).toHaveLength(4);
    expect(new Set(order.tickets.map((t) => t.code)).size).toBe(4);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(6);
    for (const t of order.tickets) {
      expect((await checkIn(world.deps, t.code, "door@example.com")).result).toBe("ok");
      expect((await checkIn(world.deps, t.code, "door@example.com")).result).toBe("already");
    }
    // One refund returns all four spots and kills all four codes.
    expect((await refundOrder(world.deps, order.id)).ok).toBe(true);
    expect((await eventAvailability(repo, event.id, world.now())).spotsLeft).toBe(10);
  });
});
