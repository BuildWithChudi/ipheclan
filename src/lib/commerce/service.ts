import { reportError } from "./alerts";
import {
  generateGuestOrderNumber,
  generateOrderNumber,
  generateTicketCode,
  isGuestOrderNumber,
  normalizeTicketCode,
} from "./codes";
import { formatMoney } from "./format";
import {
  WebhookSignatureError,
  type PaymentEvent,
  type PaymentProvider,
} from "./payments/types";
import type { CommerceRepo } from "./repo/types";
import type {
  CheckInResult,
  CustomerInput,
  EventRecord,
  OrderDetail,
  PricedLine,
  Product,
  Shipping,
} from "./types";

/** How long stock is held for an unpaid order. */
export const RESERVE_MINUTES = 15;

export type Deps = {
  repo: CommerceRepo;
  /** null = no provider configured, checkout closed. */
  provider: PaymentProvider | null;
  siteUrl: string;
  /** Called once, when an order first becomes paid. Failures are logged. */
  onPaid?: (order: OrderDetail) => Promise<void>;
  /** Tests move time by passing this. */
  now?: () => Date;
};

const nowIso = (deps: Deps) => (deps.now ? deps.now() : new Date()).toISOString();

// ---- checkout ---------------------------------------------------------------

export type CheckoutItem = {
  productId: string;
  variantId?: string | null;
  quantity: number;
};

export type CheckoutError =
  | "empty"
  | "checkout_closed"
  | "unavailable"
  | "out_of_stock"
  | "quantity"
  | "variant_required"
  | "ticket_required"
  | "shipping_required"
  | "country_not_served"
  | "rate_limited"
  | "payment_unavailable";

export const CHECKOUT_MESSAGES: Record<CheckoutError, string> = {
  empty: "There is nothing in this order.",
  checkout_closed: "Checkout is not open yet.",
  unavailable: "That is no longer on sale.",
  out_of_stock: "That just sold out. Nothing was charged. Go back to see what's left.",
  quantity: "You can't order that many. Lower the quantity and try again.",
  variant_required: "Choose a size.",
  ticket_required: "Event merch can only be ordered with a ticket.",
  shipping_required: "Enter a delivery address.",
  country_not_served: "We cannot deliver to that country yet.",
  rate_limited: "Too many unfinished orders from this connection. Try again in a few minutes.",
  payment_unavailable: "We could not reach the payment provider. Nothing was charged. Try again.",
};

export type Quote = {
  lines: PricedLine[];
  currency: string;
  subtotalMinor: number;
  deliveryMinor: number;
  totalMinor: number;
  event: EventRecord | null;
};

export type QuoteResult =
  | ({ ok: true } & Quote)
  | { ok: false; error: CheckoutError; productId?: string };

/**
 * Prices an order on the server from the catalogue. The browser only ever
 * sends product ids and quantities; nothing it says about price is used.
 */
export async function quote(
  repo: CommerceRepo,
  items: CheckoutItem[],
  shippingCountry: string | null,
  at: Date = new Date()
): Promise<QuoteResult> {
  if (items.length === 0) return { ok: false, error: "empty" };

  const lines: PricedLine[] = [];
  const products: Product[] = [];
  for (const item of items) {
    const product = await repo.getProduct(item.productId);
    if (!product || product.status !== "active") {
      return { ok: false, error: "unavailable", productId: item.productId };
    }
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > product.maxPerOrder
    ) {
      return { ok: false, error: "quantity", productId: product.id };
    }
    let variantName: string | null = null;
    if (product.variants.length > 0) {
      const variant = product.variants.find((v) => v.id === item.variantId);
      if (!variant) return { ok: false, error: "variant_required", productId: product.id };
      variantName = variant.name;
    } else if (item.variantId) {
      return { ok: false, error: "unavailable", productId: product.id };
    }
    products.push(product);
    lines.push({
      productId: product.id,
      variantId: item.variantId ?? null,
      kind: product.kind,
      name: product.name,
      variantName,
      unitPriceMinor: product.priceMinor,
      quantity: item.quantity,
    });
  }

  const currency = products[0].currency;
  if (products.some((p) => p.currency !== currency)) {
    return { ok: false, error: "unavailable" };
  }

  const tickets = products.filter((p) => p.kind === "ticket");
  const merch = products.filter((p) => p.kind === "merch");
  let event: EventRecord | null = null;
  let deliveryMinor = 0;

  if (tickets.length > 0) {
    // An event order: tickets for one event, plus merch to collect there.
    const eventId = tickets[0].eventId;
    if (!eventId || tickets.some((t) => t.eventId !== eventId)) {
      return { ok: false, error: "unavailable" };
    }
    event = await repo.getEvent(eventId);
    if (!event || event.status !== "published" || !event.startsAt) {
      return { ok: false, error: "unavailable" };
    }
    if (new Date(event.startsAt).getTime() <= at.getTime()) {
      return { ok: false, error: "unavailable" };
    }
    if (merch.some((m) => m.eventId !== eventId)) {
      return { ok: false, error: "unavailable" };
    }
  } else {
    // A shop order: delivered merch only, and only while the shop is open.
    if (merch.some((m) => m.eventId !== null)) {
      return { ok: false, error: "ticket_required" };
    }
    const settings = await repo.getSettings();
    if (!settings.shopVisible) return { ok: false, error: "unavailable" };
    if (!shippingCountry) return { ok: false, error: "shipping_required" };
    const zone = settings.delivery.find((z) => z.country === shippingCountry);
    if (!zone) return { ok: false, error: "country_not_served" };
    deliveryMinor = zone.feeMinor;
  }

  const subtotalMinor = lines.reduce((n, l) => n + l.unitPriceMinor * l.quantity, 0);
  const totalMinor = subtotalMinor + deliveryMinor;
  // No free orders: a zero price means the product is not set up yet.
  if (subtotalMinor <= 0) return { ok: false, error: "unavailable" };

  return { ok: true, lines, currency, subtotalMinor, deliveryMinor, totalMinor, event };
}

export type StartCheckoutInput = {
  items: CheckoutItem[];
  customer: CustomerInput;
  shipping: Shipping | null;
  ipHash: string | null;
};

export type StartCheckoutResult =
  | { ok: true; orderId: string; payUrl: string }
  | { ok: false; error: CheckoutError; productId?: string };

/** Reserves stock, writes a pending order and opens a payment session. */
export async function startCheckout(
  deps: Deps,
  input: StartCheckoutInput
): Promise<StartCheckoutResult> {
  if (!deps.provider) return { ok: false, error: "checkout_closed" };
  const at = deps.now ? deps.now() : new Date();

  const priced = await quote(deps.repo, input.items, input.shipping?.country ?? null, at);
  if (!priced.ok) return priced;

  const isShopOrder = priced.event === null;
  if (isShopOrder && !input.shipping) return { ok: false, error: "shipping_required" };

  const created = await deps.repo.createOrder({
    number: generateOrderNumber(),
    customer: input.customer,
    eventId: priced.event?.id ?? null,
    currency: priced.currency,
    lines: priced.lines,
    subtotalMinor: priced.subtotalMinor,
    deliveryMinor: priced.deliveryMinor,
    totalMinor: priced.totalMinor,
    shipping: isShopOrder ? input.shipping : null,
    reserveMinutes: RESERVE_MINUTES,
    ipHash: input.ipHash,
    now: at.toISOString(),
  });
  if (!created.ok) {
    return { ok: false, error: created.reason, productId: created.productId };
  }
  const order = created.order;

  try {
    const session = await deps.provider.createCheckout({
      orderId: order.id,
      orderNumber: order.number,
      amountMinor: order.totalMinor,
      currency: order.currency,
      description: priced.event ? priced.event.title : "Iphe Clan order",
      customer: {
        email: order.customer.email,
        name: order.customer.name,
        phone: order.customer.phone,
      },
      returnUrl: `${deps.siteUrl}/o/${order.id}`,
      expiresAt: order.reservedUntil,
    });
    await deps.repo.attachCheckout(order.id, deps.provider.name, session.providerRef);
    return { ok: true, orderId: order.id, payUrl: session.url };
  } catch (err) {
    reportError("payment could not start", err, `order ${order.number}`);
    await deps.repo.releaseOrder(order.id);
    return { ok: false, error: "payment_unavailable" };
  }
}

// ---- webhooks ---------------------------------------------------------------

export type WebhookOutcome =
  | "paid"
  | "duplicate"
  | "amount_mismatch"
  | "late_refunded"
  | "late_refund_failed"
  | "not_payable"
  | "payment_failed"
  | "refunded"
  | "unknown_order"
  | "ignored"
  | "bad_signature"
  | "no_provider";

/**
 * Entry point for the webhook route. Returns the HTTP status to answer with.
 * Anything unexpected throws, so the route answers 500 and the provider retries.
 */
export async function handleWebhook(
  deps: Deps,
  rawBody: string,
  headers: Headers
): Promise<{ status: number; outcome: WebhookOutcome }> {
  if (!deps.provider) return { status: 503, outcome: "no_provider" };

  let event: PaymentEvent | null;
  try {
    event = await deps.provider.verifyWebhook(rawBody, headers);
  } catch (err) {
    if (err instanceof WebhookSignatureError) return { status: 401, outcome: "bad_signature" };
    throw err;
  }
  if (!event) return { status: 200, outcome: "ignored" };

  const outcome = await applyPaymentEvent(deps, event);
  await deps.repo.recordPaymentEvent({
    id: event.id,
    provider: deps.provider.name,
    orderId: outcome === "unknown_order" ? null : event.orderId,
    type: event.type,
    amountMinor: event.amountMinor,
    currency: event.currency,
    outcome,
  });
  return { status: 200, outcome };
}

// One question per order every few seconds at most, however often the page reloads.
const lastAsked = new Map<string, number>();

/**
 * The buyer is back on the order page. If the order is still waiting, ask the
 * provider directly instead of waiting on the webhook. Same handling as a
 * webhook, so it cannot double-issue. Never throws: the page must still load.
 */
export async function confirmOnReturn(deps: Deps, orderId: string, opts: { late?: boolean } = {}) {
  try {
    const provider = deps.provider;
    if (!provider?.confirm) return;
    const order = await deps.repo.getOrder(orderId);
    if (!order || !order.providerRef || order.provider !== provider.name) return;
    // An expired hold is only re-checked when the buyer has just come back
    // from paying: that is the "paid a moment too late" case.
    if (order.status !== "pending" && !(order.status === "expired" && opts.late)) return;

    const at = (deps.now ? deps.now() : new Date()).getTime();
    if (at - (lastAsked.get(order.id) ?? 0) < 4_000) return;
    lastAsked.set(order.id, at);
    if (lastAsked.size > 500) lastAsked.clear();

    const event = await provider.confirm(order.providerRef);
    if (!event || event.type !== "payment.succeeded") return;
    // Trust our own record of which order this checkout belongs to.
    const outcome = await applyPaymentEvent(deps, { ...event, orderId: order.id });
    if (outcome !== "paid" && outcome !== "duplicate") {
      // Paystack says paid, but it did not end as a clean sale here (wrong
      // amount, or paid after the hold ran out). Someone needs to look.
      reportError("payment on return needs a look", outcome, `order ${order.number}`);
    }
    await deps.repo.recordPaymentEvent({
      id: event.id,
      provider: provider.name,
      orderId: order.id,
      type: event.type,
      amountMinor: event.amountMinor,
      currency: event.currency,
      outcome,
    });
  } catch (err) {
    reportError("payment check on return failed", err);
  }
}

/**
 * Applies a verified event. Safe to run any number of times for the same
 * event: the order's state, not a "seen before" flag, decides what happens,
 * so a retry after a crash still completes the work.
 */
export async function applyPaymentEvent(deps: Deps, event: PaymentEvent): Promise<WebhookOutcome> {
  const isUuid = /^[0-9a-f-]{36}$/i.test(event.orderId);
  const order = isUuid ? await deps.repo.getOrder(event.orderId) : null;
  if (!order) return "unknown_order";

  if (event.type === "payment.failed") return "payment_failed";

  if (event.type === "refund.succeeded") {
    const res = await deps.repo.markOrderRefunded({
      orderId: order.id,
      refundRef: event.paymentRef,
      now: nowIso(deps),
    });
    return res.result === "refunded" ? "refunded" : "duplicate";
  }

  // payment.succeeded
  if (
    event.amountMinor !== order.totalMinor ||
    event.currency.toUpperCase() !== order.currency.toUpperCase()
  ) {
    if (order.status !== "paid") {
      await deps.repo.flagOrder(
        order.id,
        `The provider reported a payment of ${formatMoney(event.amountMinor, event.currency)} ` +
          `but this order totals ${formatMoney(order.totalMinor, order.currency)}. ` +
          `It was NOT marked paid and no ticket was issued. Check the payment ` +
          `(${event.paymentRef}) in the provider dashboard.`
      );
    }
    return "amount_mismatch";
  }

  const units = order.items
    .filter((i) => i.kind === "ticket")
    .reduce((n, i) => n + i.quantity, 0);
  const res = await deps.repo.markOrderPaid({
    orderId: order.id,
    paymentRef: event.paymentRef,
    ticketCodes: Array.from({ length: units }, generateTicketCode),
    now: nowIso(deps),
  });

  switch (res.result) {
    case "paid":
      if (deps.onPaid && res.order) {
        try {
          await deps.onPaid(res.order);
        } catch (err) {
          console.error("[commerce] onPaid failed for", order.number, err);
        }
      }
      return "paid";

    case "already_paid":
      return "duplicate";

    case "sold_out":
      // The buyer paid after their hold lapsed and someone else got the stock.
      try {
        const refund = await deps.provider!.refund({
          orderId: order.id,
          paymentRef: event.paymentRef,
          amountMinor: event.amountMinor,
          currency: event.currency,
          reason: "Paid after the reservation ended; sold out.",
        });
        await deps.repo.markOrderRefunded({
          orderId: order.id,
          refundRef: refund.refundRef,
          note: "Paid after the 15 minute hold ended, by which time it had sold out. Refunded automatically.",
          now: nowIso(deps),
        });
        return "late_refunded";
      } catch (err) {
        console.error("[commerce] late refund failed for", order.number, err);
        await deps.repo.flagOrder(
          order.id,
          `Paid after the hold ended and it had sold out, and the automatic refund FAILED. ` +
            `Refund payment ${event.paymentRef} by hand in the provider dashboard.`
        );
        return "late_refund_failed";
      }

    case "not_payable":
      await deps.repo.flagOrder(
        order.id,
        `A payment (${event.paymentRef}) arrived for this order after it was refunded. Check the provider dashboard.`
      );
      return "not_payable";
  }
}

// ---- refunds ----------------------------------------------------------------

export type RefundResult =
  | { ok: true; order: OrderDetail }
  | { ok: false; error: "not_found" | "not_paid" | "no_provider" | "provider_failed" };

/** Sends the money back, voids the tickets and returns the stock. */
export async function refundOrder(deps: Deps, orderId: string): Promise<RefundResult> {
  const order = await deps.repo.getOrder(orderId);
  if (!order) return { ok: false, error: "not_found" };
  if (order.status !== "paid" || !order.paymentRef) return { ok: false, error: "not_paid" };

  // Guest tickets were never paid for: cancel them without touching the
  // payment company. Both conditions must hold, so a real sale can never
  // take this path and be cancelled without its money going back.
  if (isGuestOrderNumber(order.number) && order.totalMinor === 0) {
    const res = await deps.repo.markOrderRefunded({
      orderId: order.id,
      refundRef: "guest-cancelled",
      now: nowIso(deps),
    });
    return { ok: true, order: res.order ?? order };
  }

  if (!deps.provider) return { ok: false, error: "no_provider" };

  let refundRef: string;
  try {
    const refund = await deps.provider.refund({
      orderId: order.id,
      paymentRef: order.paymentRef,
      amountMinor: order.totalMinor,
      currency: order.currency,
      reason: "Refunded by the organiser.",
    });
    refundRef = refund.refundRef;
  } catch (err) {
    console.error("[commerce] refund failed for", order.number, err);
    return { ok: false, error: "provider_failed" };
  }

  const res = await deps.repo.markOrderRefunded({
    orderId: order.id,
    refundRef,
    now: nowIso(deps),
  });
  return { ok: true, order: res.order ?? order };
}

// ---- guest tickets ----------------------------------------------------------

/** The most guest tickets one press of the button can issue. */
export const GUEST_MAX = 10;

export type GuestTicketsResult =
  | { ok: true; order: OrderDetail; emailed: boolean }
  | {
      ok: false;
      error: "bad_quantity" | "no_event" | "event_over" | "no_ticket" | "out_of_stock" | "unavailable" | "failed";
    };

/**
 * Tickets the organiser gives away. Nothing is charged and the payment
 * company is never involved, but everything else is the ordinary path on
 * purpose: the same atomic stock check (a giveaway cannot oversell the room),
 * the same ticket codes, the same email, the same scan at the door.
 *
 * It is an order for 0 with its own number prefix, marked paid at once. The
 * payment reference records who issued it.
 */
export async function issueGuestTickets(
  deps: Deps,
  input: { eventId: string; name: string; email: string; quantity: number; issuedBy: string }
): Promise<GuestTicketsResult> {
  const { repo } = deps;
  const at = deps.now ? deps.now() : new Date();
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > GUEST_MAX) {
    return { ok: false, error: "bad_quantity" };
  }
  const event = await repo.getEvent(input.eventId);
  if (!event || event.status !== "published") return { ok: false, error: "no_event" };
  // Still allowed on the day itself; closed from the day after.
  if (event.startsAt && at.getTime() > new Date(event.startsAt).getTime() + 12 * 3_600_000) {
    return { ok: false, error: "event_over" };
  }
  const ticket = (await repo.listProducts({ eventId: event.id, kind: "ticket", activeOnly: true }))[0];
  if (!ticket) return { ok: false, error: "no_ticket" };

  const created = await repo.createOrder({
    number: generateGuestOrderNumber(),
    customer: {
      name: input.name,
      email: input.email,
      phone: "",
      city: "",
      // A gift is not permission to market to someone.
      marketingConsent: false,
    },
    eventId: event.id,
    currency: ticket.currency,
    lines: [
      {
        productId: ticket.id,
        variantId: null,
        kind: "ticket",
        name: `${ticket.name} (guest)`,
        variantName: null,
        unitPriceMinor: 0,
        quantity: input.quantity,
      },
    ],
    subtotalMinor: 0,
    deliveryMinor: 0,
    totalMinor: 0,
    shipping: null,
    reserveMinutes: RESERVE_MINUTES,
    ipHash: null,
    now: at.toISOString(),
  });
  if (!created.ok) {
    return { ok: false, error: created.reason === "out_of_stock" ? "out_of_stock" : "unavailable" };
  }

  const res = await repo.markOrderPaid({
    orderId: created.order.id,
    paymentRef: `guest:${input.issuedBy}`,
    ticketCodes: Array.from({ length: input.quantity }, generateTicketCode),
    now: at.toISOString(),
  });
  if (res.result !== "paid" || !res.order) {
    // Should not happen: the stock was just taken. Give it back and say so.
    await repo.releaseOrder(created.order.id).catch(() => {});
    reportError("guest tickets could not be issued", new Error(res.result), created.order.number);
    return { ok: false, error: "failed" };
  }

  let emailed = false;
  if (deps.onPaid) {
    try {
      await deps.onPaid(res.order);
      emailed = true;
    } catch (err) {
      reportError("guest ticket email failed", err, res.order.number);
    }
  }
  return { ok: true, order: res.order, emailed };
}

// ---- door -------------------------------------------------------------------

export async function checkIn(deps: Deps, scanned: string, by: string): Promise<CheckInResult> {
  const code = normalizeTicketCode(scanned);
  if (!code) return { result: "not_found", ticket: null };
  return deps.repo.checkInTicket(code, by, nowIso(deps));
}

// ---- availability -----------------------------------------------------------

export type EventAvailability = {
  spotsLeft: number;
  tickets: Product[];
  addOns: Product[];
};

/** Live numbers for an event. Lapsed holds are released first. */
export async function eventAvailability(
  repo: CommerceRepo,
  eventId: string,
  at?: Date
): Promise<EventAvailability> {
  await repo.expireOrders(at?.toISOString());
  const products = await repo.listProducts({ eventId, activeOnly: true });
  const tickets = products.filter((p) => p.kind === "ticket");
  return {
    spotsLeft: tickets.reduce((n, p) => n + p.stock, 0),
    tickets,
    addOns: products.filter((p) => p.kind === "merch"),
  };
}

export const unitsLeft = (p: Product) =>
  p.variants.length > 0 ? p.variants.reduce((n, v) => n + v.stock, 0) : p.stock;

// ---- publishing rules -------------------------------------------------------

/** Why an event cannot go public yet. Empty = good to publish. */
export function publishBlockers(event: EventRecord, tickets: Product[]): string[] {
  const out: string[] = [];
  if (event.clientTodo) out.push("Clear the open questions note once the client has confirmed.");
  if (!event.startsAt) out.push("Set the date and start time.");
  if (!event.venue) out.push("Set the venue.");
  const live = tickets.filter((t) => t.status === "active");
  if (live.length === 0) out.push("Set a ticket to Active.");
  if (live.some((t) => t.priceMinor <= 0)) out.push("Set the ticket price.");
  return out;
}
