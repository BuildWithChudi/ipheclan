import { reportError } from "../alerts";
import type {
  AdminRole,
  TeamMember,
  CheckInResult,
  CreateOrderInput,
  CreateOrderResult,
  EventInput,
  EventRecord,
  Fan,
  Guest,
  MarkPaidResult,
  MarkRefundedResult,
  OrderDetail,
  OrderSummary,
  PaymentEventRecord,
  Product,
  ProductInput,
  Settings,
  Stats,
  TicketDetail,
  Waiter,
  WaitlistInput,
} from "../types";
import type { CommerceRepo } from "./types";

/**
 * Calls one function in the "ipheclan" Postgres schema with a single jsonb
 * argument and returns its jsonb result. Supabase supplies this in production;
 * the tests supply one backed by an in-process Postgres, so the SQL in
 * supabase/schema.sql is what actually gets tested.
 */
export type Rpc = (fn: string, payload: Record<string, unknown>) => Promise<unknown>;

const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function mapKeys(value: unknown, fn: (k: string) => string): unknown {
  if (Array.isArray(value)) return value.map((v) => mapKeys(v, fn));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [fn(k), mapKeys(v, fn)])
    );
  }
  return value;
}

/**
 * Storage on Postgres. Every method is one call to a SQL function, so each is
 * one transaction, and all the rules live in supabase/schema.sql.
 */
export class SqlRepo implements CommerceRepo {
  readonly kind = "supabase" as const;

  async schemaVersion() {
    try {
      return Number(await this.rpc("schema_version", {})) || 0;
    } catch {
      return 0;
    }
  }

  constructor(private readonly rpc: Rpc) {}

  private async call<T>(fn: string, payload: object = {}): Promise<T> {
    try {
      const out = await this.rpc(fn, mapKeys(payload, toSnake) as Record<string, unknown>);
      return mapKeys(out, toCamel) as T;
    } catch (err) {
      const e = err as { code?: string; message?: string };
      // A taken slug is the admin's typo, not a fault.
      if (!(e.code === "23505" || /duplicate key/.test(e.message ?? ""))) reportError(`database ${fn}`, err);
      throw err;
    }
  }

  private async save<T>(fn: string, payload: object): Promise<T> {
    try {
      return await this.call<T>(fn, payload);
    } catch (err) {
      const e = err as { code?: string; message?: string };
      if (e.code === "23505" || /duplicate key/.test(e.message ?? "")) {
        throw new Error("slug_taken");
      }
      throw err;
    }
  }

  listTeam() {
    return this.call<TeamMember[]>("list_team");
  }
  getTeamMember(email: string) {
    return this.call<TeamMember | null>("get_team_member", { email });
  }
  saveTeamMember(email: string, role: AdminRole) {
    return this.call<TeamMember>("save_team_member", { email, role });
  }
  async removeTeamMember(email: string) {
    await this.call<null>("remove_team_member", { email });
  }

  getSettings() {
    return this.call<Settings>("get_settings");
  }
  updateSettings(patch: Partial<Settings>) {
    return this.call<Settings>("update_settings", patch);
  }

  listEvents(opts: { publishedOnly?: boolean } = {}) {
    return this.call<EventRecord[]>("list_events", opts);
  }
  getEvent(id: string) {
    return this.call<EventRecord | null>("get_event", { id });
  }
  getEventBySlug(slug: string) {
    return this.call<EventRecord | null>("get_event", { slug });
  }
  saveEvent(input: EventInput) {
    return this.save<EventRecord>("save_event", input);
  }

  listProducts(opts: Parameters<CommerceRepo["listProducts"]>[0] = {}) {
    return this.call<Product[]>("list_products", opts);
  }
  getProduct(id: string) {
    return this.call<Product | null>("get_product", { id });
  }
  getProductBySlug(slug: string) {
    return this.call<Product | null>("get_product", { slug });
  }
  saveProduct(input: ProductInput) {
    return this.save<Product>("save_product", input);
  }

  createOrder(input: CreateOrderInput) {
    return this.call<CreateOrderResult>("create_order", input);
  }
  getOrder(id: string) {
    return this.call<OrderDetail | null>("get_order", { id });
  }
  async attachCheckout(orderId: string, provider: string, providerRef: string) {
    await this.call("attach_checkout", { orderId, provider, providerRef });
  }
  async releaseOrder(orderId: string) {
    await this.call("release_order", { orderId });
  }
  expireOrders(now?: string) {
    return this.call<number>("expire_orders", { now });
  }
  recordPaymentEvent(event: PaymentEventRecord) {
    return this.call<boolean>("record_payment_event", event);
  }
  markOrderPaid(input: Parameters<CommerceRepo["markOrderPaid"]>[0]) {
    return this.call<MarkPaidResult>("mark_order_paid", input);
  }
  markOrderRefunded(input: Parameters<CommerceRepo["markOrderRefunded"]>[0]) {
    return this.call<MarkRefundedResult>("mark_order_refunded", input);
  }
  async flagOrder(orderId: string, attention: string | null) {
    await this.call("flag_order", { orderId, attention });
  }

  getTicket(code: string) {
    return this.call<TicketDetail | null>("get_ticket", { code });
  }
  checkInTicket(code: string, by: string, now?: string) {
    return this.call<CheckInResult>("check_in_ticket", { code, by, now });
  }

  joinWaitlist(input: WaitlistInput) {
    return this.call<"joined" | "already">("join_waitlist", input);
  }
  listWaiting(opts: { productId?: string } = {}) {
    return this.call<Waiter[]>("list_waiting", opts);
  }
  markWaitlistNotified(productId: string, emails: string[], now?: string) {
    return this.call<number>("mark_waitlist_notified", { productId, emails, now });
  }

  getStats() {
    return this.call<Stats>("get_stats");
  }
  listOrders(opts: { limit?: number; attentionOnly?: boolean } = {}) {
    return this.call<OrderSummary[]>("list_orders", opts);
  }
  listGuests(opts: { eventId?: string; q?: string } = {}) {
    return this.call<Guest[]>("list_guests", opts);
  }
  listFans() {
    return this.call<Fan[]>("list_fans");
  }
}
