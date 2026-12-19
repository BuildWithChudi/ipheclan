import { SCHEMA_VERSION } from "./types";
import { randomUUID } from "node:crypto";
import type {
  AdminRole,
  TeamMember,
  CheckInResult,
  CreateOrderInput,
  CreateOrderResult,
  Customer,
  CustomerInput,
  EventInput,
  EventRecord,
  EventStats,
  Fan,
  Guest,
  MarkPaidResult,
  MarkRefundedResult,
  Order,
  OrderDetail,
  OrderItem,
  OrderSummary,
  PaymentEventRecord,
  Product,
  ProductInput,
  Settings,
  Stats,
  Ticket,
  TicketDetail,
  Variant,
  Waiter,
  WaitlistInput,
} from "../types";
import type { CommerceRepo } from "./types";

type StoredOrder = Order & { items: OrderItem[]; ipHash: string | null };
type WaitlistRow = {
  id: string;
  productId: string;
  customerId: string;
  createdAt: string;
  notifiedAt: string | null;
};

export const MAX_PENDING_PER_IP = 3;

const iso = (now?: string) => now ?? new Date().toISOString();
const clone = <T>(v: T): T => structuredClone(v);

/**
 * In-process store for development and tests. Node runs one piece of JS at a
 * time, so a method body with no `await` inside it is atomic, which is how the
 * ATOMIC methods keep their promise here. Data is lost on restart.
 */
export class MemoryRepo implements CommerceRepo {
  readonly kind = "memory" as const;

  async schemaVersion() {
    return SCHEMA_VERSION;
  }

  private settings: Settings = { shopVisible: false, currency: "NGN", delivery: [] };
  private events = new Map<string, EventRecord>();
  private products = new Map<string, Product>();
  private customers = new Map<string, Customer>();
  private orders = new Map<string, StoredOrder>();
  private tickets = new Map<string, Ticket>(); // by code
  private waitlist: WaitlistRow[] = [];
  private paymentEvents = new Map<string, PaymentEventRecord>();

  // ---- settings -------------------------------------------------------------

  private team = new Map<string, TeamMember>();

  async listTeam() {
    return [...this.team.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((m) => clone(m));
  }
  async getTeamMember(email: string) {
    const m = this.team.get(email.toLowerCase());
    return m ? clone(m) : null;
  }
  async saveTeamMember(email: string, role: AdminRole) {
    const key = email.toLowerCase();
    const member = { email: key, role, createdAt: this.team.get(key)?.createdAt ?? new Date().toISOString() };
    this.team.set(key, member);
    return clone(member);
  }
  async removeTeamMember(email: string) {
    this.team.delete(email.toLowerCase());
  }

  async getSettings() {
    return clone(this.settings);
  }

  async updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...clone(patch) };
    return clone(this.settings);
  }

  // ---- events ---------------------------------------------------------------

  async listEvents(opts: { publishedOnly?: boolean } = {}) {
    return [...this.events.values()]
      .filter((e) => !opts.publishedOnly || e.status === "published")
      .sort((a, b) => (a.startsAt ?? "9999").localeCompare(b.startsAt ?? "9999"))
      .map(clone);
  }

  async getEvent(id: string) {
    const e = this.events.get(id);
    return e ? clone(e) : null;
  }

  async getEventBySlug(slug: string) {
    const e = [...this.events.values()].find((x) => x.slug === slug);
    return e ? clone(e) : null;
  }

  async saveEvent(input: EventInput) {
    const existing = input.id ? this.events.get(input.id) : undefined;
    const clash = [...this.events.values()].find(
      (e) => e.slug === input.slug && e.id !== existing?.id
    );
    if (clash) throw new Error("slug_taken");
    const record: EventRecord = {
      ...clone(input),
      id: existing?.id ?? input.id ?? randomUUID(),
      createdAt: existing?.createdAt ?? iso(),
    };
    this.events.set(record.id, record);
    return clone(record);
  }

  // ---- products -------------------------------------------------------------

  async listProducts(
    opts: Parameters<CommerceRepo["listProducts"]>[0] = {}
  ) {
    return [...this.products.values()]
      .filter((p) => !opts.kind || p.kind === opts.kind)
      .filter((p) => !opts.eventId || p.eventId === opts.eventId)
      .filter((p) => !opts.shopOnly || (p.kind === "merch" && p.eventId === null))
      .filter((p) => !opts.activeOnly || p.status === "active")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(clone);
  }

  async getProduct(id: string) {
    const p = this.products.get(id);
    return p ? clone(p) : null;
  }

  async getProductBySlug(slug: string) {
    const p = [...this.products.values()].find((x) => x.slug === slug);
    return p ? clone(p) : null;
  }

  async saveProduct(input: ProductInput) {
    const existing = input.id ? this.products.get(input.id) : undefined;
    const clash = [...this.products.values()].find(
      (p) => p.slug === input.slug && p.id !== existing?.id
    );
    if (clash) throw new Error("slug_taken");
    const id = existing?.id ?? input.id ?? randomUUID();
    const variants: Variant[] = input.variants.map((v, i) => ({
      id: v.id && existing?.variants.some((x) => x.id === v.id) ? v.id : randomUUID(),
      productId: id,
      name: v.name,
      stock: v.stock,
      sortOrder: i,
    }));
    const { variants: _drop, ...rest } = clone(input);
    void _drop;
    const record: Product = {
      ...rest,
      id,
      variants,
      createdAt: existing?.createdAt ?? iso(),
    };
    this.products.set(id, record);
    return clone(record);
  }

  // ---- customers ------------------------------------------------------------

  private upsertCustomer(input: CustomerInput, now: string): Customer {
    const email = input.email.trim().toLowerCase();
    const existing = [...this.customers.values()].find((c) => c.email === email);
    if (existing) {
      existing.name = input.name || existing.name;
      existing.phone = input.phone || existing.phone;
      existing.city = input.city || existing.city;
      existing.country = input.country || existing.country;
      existing.instagram = input.instagram || existing.instagram;
      if (input.marketingConsent && !existing.marketingConsent) {
        existing.marketingConsent = true;
        existing.consentAt = now;
      }
      return existing;
    }
    const created: Customer = {
      id: randomUUID(),
      email,
      name: input.name,
      phone: input.phone,
      city: input.city,
      country: input.country ?? "",
      instagram: input.instagram ?? "",
      marketingConsent: input.marketingConsent,
      consentAt: input.marketingConsent ? now : null,
      createdAt: now,
    };
    this.customers.set(created.id, created);
    return created;
  }

  // ---- stock ----------------------------------------------------------------

  private available(productId: string, variantId: string | null): number | null {
    const p = this.products.get(productId);
    if (!p) return null;
    if (variantId) {
      const v = p.variants.find((x) => x.id === variantId);
      return v ? v.stock : null;
    }
    return p.variants.length > 0 ? null : p.stock;
  }

  private adjust(productId: string, variantId: string | null, delta: number) {
    const p = this.products.get(productId);
    if (!p) return;
    if (variantId) {
      const v = p.variants.find((x) => x.id === variantId);
      if (v) v.stock += delta;
    } else {
      p.stock += delta;
    }
  }

  private release(order: StoredOrder) {
    for (const item of order.items) {
      this.adjust(item.productId, item.variantId, item.quantity);
    }
  }

  // ---- orders ---------------------------------------------------------------

  private detail(order: StoredOrder): OrderDetail {
    const { ipHash: _ip, ...rest } = order;
    void _ip;
    return clone({
      ...rest,
      customer: this.customers.get(order.customerId)!,
      tickets: [...this.tickets.values()]
        .filter((t) => t.orderId === order.id)
        .sort((a, b) => a.code.localeCompare(b.code)),
    });
  }

  private expireNow(now: string): number {
    let n = 0;
    for (const o of this.orders.values()) {
      if (o.status === "pending" && o.reservedUntil <= now) {
        o.status = "expired";
        this.release(o);
        n++;
      }
    }
    return n;
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const now = iso(input.now);
    this.expireNow(now);

    // A buyer who starts again gives back whatever they were holding.
    const email = input.customer.email.trim().toLowerCase();
    const prior = [...this.customers.values()].find((c) => c.email === email);
    if (prior) {
      for (const o of this.orders.values()) {
        if (o.status === "pending" && o.customerId === prior.id) {
          o.status = "expired";
          this.release(o);
        }
      }
    }

    if (input.ipHash) {
      const held = [...this.orders.values()].filter(
        (o) => o.status === "pending" && o.ipHash === input.ipHash
      ).length;
      if (held >= MAX_PENDING_PER_IP) return { ok: false, reason: "rate_limited" };
    }

    // Check every line before touching anything.
    const need = new Map<string, number>();
    for (const line of input.lines) {
      const p = this.products.get(line.productId);
      if (!p || p.status !== "active") {
        return { ok: false, reason: "unavailable", productId: line.productId };
      }
      if (p.kind === "ticket") {
        const ev = p.eventId ? this.events.get(p.eventId) : undefined;
        if (!ev || ev.status !== "published") {
          return { ok: false, reason: "unavailable", productId: line.productId };
        }
      }
      const key = `${line.productId}|${line.variantId ?? ""}`;
      need.set(key, (need.get(key) ?? 0) + line.quantity);
    }
    for (const [key, qty] of need) {
      const [productId, variantId] = key.split("|");
      const have = this.available(productId, variantId || null);
      if (have === null) return { ok: false, reason: "unavailable", productId };
      if (have < qty) return { ok: false, reason: "out_of_stock", productId };
    }

    for (const [key, qty] of need) {
      const [productId, variantId] = key.split("|");
      this.adjust(productId, variantId || null, -qty);
    }

    const customer = this.upsertCustomer(input.customer, now);
    const order: StoredOrder = {
      id: randomUUID(),
      number: input.number,
      status: "pending",
      customerId: customer.id,
      eventId: input.eventId,
      currency: input.currency,
      subtotalMinor: input.subtotalMinor,
      deliveryMinor: input.deliveryMinor,
      totalMinor: input.totalMinor,
      shipping: input.shipping ? clone(input.shipping) : null,
      reservedUntil: new Date(
        new Date(now).getTime() + input.reserveMinutes * 60_000
      ).toISOString(),
      provider: null,
      providerRef: null,
      paymentRef: null,
      refundRef: null,
      paidAt: null,
      refundedAt: null,
      attention: null,
      createdAt: now,
      ipHash: input.ipHash,
      items: input.lines.map((l) => ({ id: randomUUID(), ...clone(l) })),
    };
    this.orders.set(order.id, order);
    return { ok: true, order: this.detail(order) };
  }

  async getOrder(id: string) {
    const o = this.orders.get(id);
    return o ? this.detail(o) : null;
  }

  async attachCheckout(orderId: string, provider: string, providerRef: string) {
    const o = this.orders.get(orderId);
    if (!o) return;
    o.provider = provider;
    o.providerRef = providerRef;
  }

  async releaseOrder(orderId: string) {
    const o = this.orders.get(orderId);
    if (!o || o.status !== "pending") return;
    o.status = "expired";
    this.release(o);
  }

  async expireOrders(now?: string) {
    return this.expireNow(iso(now));
  }

  async recordPaymentEvent(event: PaymentEventRecord) {
    if (this.paymentEvents.has(event.id)) return false;
    this.paymentEvents.set(event.id, clone(event));
    return true;
  }

  async markOrderPaid(input: {
    orderId: string;
    paymentRef: string;
    ticketCodes: string[];
    now?: string;
  }): Promise<MarkPaidResult> {
    const now = iso(input.now);
    const o = this.orders.get(input.orderId);
    if (!o) return { result: "not_payable", order: null };
    if (o.status === "paid") return { result: "already_paid", order: this.detail(o) };
    if (o.status === "refunded") return { result: "not_payable", order: this.detail(o) };

    if (o.status === "expired") {
      // Paid after the hold lapsed. Take the stock again if it is still there.
      const short = o.items.some((i) => {
        const have = this.available(i.productId, i.variantId);
        return have === null || have < i.quantity;
      });
      if (short) {
        o.paymentRef = input.paymentRef;
        return { result: "sold_out", order: this.detail(o) };
      }
      for (const i of o.items) this.adjust(i.productId, i.variantId, -i.quantity);
    }

    const units = o.items
      .filter((i) => i.kind === "ticket")
      .reduce((n, i) => n + i.quantity, 0);
    if (input.ticketCodes.length < units) throw new Error("not_enough_ticket_codes");

    o.status = "paid";
    o.paidAt = now;
    o.paymentRef = input.paymentRef;
    const customer = this.customers.get(o.customerId)!;
    let next = 0;
    for (const item of o.items) {
      if (item.kind !== "ticket") continue;
      const product = this.products.get(item.productId);
      for (let n = 0; n < item.quantity; n++) {
        const code = input.ticketCodes[next++];
        this.tickets.set(code, {
          id: randomUUID(),
          code,
          orderId: o.id,
          eventId: product?.eventId ?? o.eventId ?? "",
          productId: item.productId,
          holderName: customer.name,
          status: "valid",
          checkedInAt: null,
          checkedInBy: null,
          createdAt: now,
        });
      }
    }
    return { result: "paid", order: this.detail(o) };
  }

  async markOrderRefunded(input: {
    orderId: string;
    refundRef: string;
    note?: string;
    now?: string;
  }): Promise<MarkRefundedResult> {
    const now = iso(input.now);
    const o = this.orders.get(input.orderId);
    if (!o) return { result: "not_refundable", order: null };
    if (o.status === "refunded") {
      return { result: "already_refunded", order: this.detail(o) };
    }
    // An expired order can be refunded only if money actually arrived for it.
    if (o.status === "pending" || (o.status === "expired" && !o.paymentRef)) {
      return { result: "not_refundable", order: this.detail(o) };
    }
    if (o.status === "paid") {
      this.release(o);
      for (const t of this.tickets.values()) {
        if (t.orderId === o.id) t.status = "void";
      }
    }
    o.status = "refunded";
    o.refundedAt = now;
    o.refundRef = input.refundRef;
    if (input.note) o.attention = input.note;
    return { result: "refunded", order: this.detail(o) };
  }

  async flagOrder(orderId: string, attention: string | null) {
    const o = this.orders.get(orderId);
    if (o) o.attention = attention;
  }

  // ---- tickets --------------------------------------------------------------

  private addOns(order: StoredOrder): string {
    return order.items
      .filter((i) => i.kind === "merch")
      .map((i) => `${i.quantity} x ${i.name}${i.variantName ? ` (${i.variantName})` : ""}`)
      .join(", ");
  }

  private ticketDetail(t: Ticket): TicketDetail | null {
    const order = this.orders.get(t.orderId);
    const event = this.events.get(t.eventId);
    if (!order || !event) return null;
    return clone({
      ...t,
      productName: this.products.get(t.productId)?.name ?? "Ticket",
      orderNumber: order.number,
      orderStatus: order.status,
      addOns: this.addOns(order),
      event,
    });
  }

  async getTicket(code: string) {
    const t = this.tickets.get(code);
    return t ? this.ticketDetail(t) : null;
  }

  async checkInTicket(code: string, by: string, now?: string): Promise<CheckInResult> {
    const t = this.tickets.get(code);
    if (!t) return { result: "not_found", ticket: null };
    if (t.status !== "valid") return { result: "void", ticket: this.ticketDetail(t) };
    if (t.checkedInAt) return { result: "already", ticket: this.ticketDetail(t) };
    t.checkedInAt = iso(now);
    t.checkedInBy = by;
    return { result: "ok", ticket: this.ticketDetail(t) };
  }

  // ---- waitlist -------------------------------------------------------------

  async joinWaitlist(input: WaitlistInput) {
    const now = iso(input.now);
    const customer = this.upsertCustomer(input.customer, now);
    const dup = this.waitlist.some(
      (w) => w.productId === input.productId && w.customerId === customer.id
    );
    if (dup) return "already" as const;
    this.waitlist.push({
      id: randomUUID(),
      productId: input.productId,
      customerId: customer.id,
      createdAt: now,
      notifiedAt: null,
    });
    return "joined" as const;
  }

  async listWaiting(opts: { productId?: string } = {}) {
    const rows: Waiter[] = [];
    for (const w of this.waitlist) {
      if (opts.productId && w.productId !== opts.productId) continue;
      const c = this.customers.get(w.customerId);
      const p = this.products.get(w.productId);
      if (!c || !p) continue;
      rows.push({
        productId: w.productId,
        productName: p.name,
        email: c.email,
        name: c.name,
        joinedAt: w.createdAt,
        notifiedAt: w.notifiedAt,
      });
    }
    return rows.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  }

  async markWaitlistNotified(productId: string, emails: string[], now?: string) {
    const when = iso(now);
    const set = new Set(emails.map((e) => e.toLowerCase()));
    let n = 0;
    for (const w of this.waitlist) {
      if (w.productId !== productId || w.notifiedAt) continue;
      const c = this.customers.get(w.customerId);
      if (!c || !set.has(c.email.toLowerCase())) continue;
      w.notifiedAt = when;
      n++;
    }
    return n;
  }

  // ---- admin reads ----------------------------------------------------------

  async getStats(): Promise<Stats> {
    const paid = [...this.orders.values()].filter((o) => o.status === "paid");
    const money = new Map<string, number>();
    for (const o of paid) {
      money.set(o.currency, (money.get(o.currency) ?? 0) + o.totalMinor);
    }
    const valid = [...this.tickets.values()].filter((t) => t.status === "valid");
    const events: EventStats[] = (await this.listEvents()).map((e) => {
      const ticketProducts = [...this.products.values()].filter(
        (p) => p.kind === "ticket" && p.eventId === e.id
      );
      const ids = new Set(ticketProducts.map((p) => p.id));
      const mine = valid.filter((t) => t.eventId === e.id);
      return {
        eventId: e.id,
        title: e.title,
        status: e.status,
        sold: mine.length,
        checkedIn: mine.filter((t) => t.checkedInAt).length,
        left: ticketProducts
          .filter((p) => p.status === "active")
          .reduce((n, p) => n + p.stock, 0),
        waitlist: this.waitlist.filter((w) => ids.has(w.productId)).length,
      };
    });
    return {
      moneyIn: [...money].map(([currency, amountMinor]) => ({ currency, amountMinor })),
      paidOrders: paid.length,
      ticketsSold: valid.length,
      fans: (await this.listFans()).length,
      events,
    };
  }

  async listOrders(opts: { limit?: number; attentionOnly?: boolean } = {}) {
    return [...this.orders.values()]
      .filter((o) => !opts.attentionOnly || o.attention)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, opts.limit ?? 50)
      .map((o): OrderSummary => {
        const c = this.customers.get(o.customerId)!;
        const { items, ipHash: _ip, ...rest } = o;
        void _ip;
        return clone({
          ...rest,
          customerName: c.name,
          customerEmail: c.email,
          itemSummary: items
            .map((i) => `${i.quantity} x ${i.name}${i.variantName ? ` (${i.variantName})` : ""}`)
            .join(", "),
        });
      });
  }

  async listGuests(opts: { eventId?: string; q?: string } = {}) {
    const q = opts.q?.trim().toLowerCase();
    const rows: Guest[] = [];
    for (const t of this.tickets.values()) {
      if (opts.eventId && t.eventId !== opts.eventId) continue;
      const order = this.orders.get(t.orderId)!;
      const c = this.customers.get(order.customerId)!;
      const guest: Guest = {
        ticketCode: t.code,
        holderName: t.holderName,
        email: c.email,
        phone: c.phone,
        city: c.city,
        instagram: c.instagram,
        productName: this.products.get(t.productId)?.name ?? "Ticket",
        eventId: t.eventId,
        status: t.status,
        checkedInAt: t.checkedInAt,
        orderId: order.id,
        orderNumber: order.number,
        addOns: this.addOns(order),
      };
      if (q) {
        const hay = [guest.holderName, guest.email, guest.phone, guest.ticketCode, guest.orderNumber]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      rows.push(guest);
    }
    return rows.sort((a, b) => a.holderName.localeCompare(b.holderName));
  }

  async listFans() {
    const fans: Fan[] = [];
    for (const c of this.customers.values()) {
      const paidOrders = [...this.orders.values()].filter(
        (o) => o.customerId === c.id && (o.status === "paid" || o.status === "refunded")
      ).length;
      const waiting = this.waitlist.some((w) => w.customerId === c.id);
      if (!paidOrders && !waiting) continue;
      fans.push({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        city: c.city,
        country: c.country,
        instagram: c.instagram,
        marketingConsent: c.marketingConsent,
        consentAt: c.consentAt,
        source: paidOrders && waiting ? "both" : paidOrders ? "buyer" : "waitlist",
        waitingFor: this.waitlist
          .filter((w) => w.customerId === c.id)
          .map((w) => this.products.get(w.productId)?.name ?? "")
          .filter(Boolean)
          .sort(),
        paidOrders,
        createdAt: c.createdAt,
      });
    }
    return fans.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
