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
  ProductKind,
  Settings,
  Stats,
  TicketDetail,
  Waiter,
  WaitlistInput,
} from "../types";

/**
 * Everything the app knows about storage. Two implementations:
 *  - memory.ts   in-process, for local development and tests
 *  - sql.ts      Postgres functions in supabase/schema.sql (Supabase in prod)
 *
 * The methods marked ATOMIC must be all-or-nothing and safe under concurrent
 * callers. That is where "two people can never buy the last ticket" lives.
 */
/**
 * Bump this, and `ipheclan.schema_version()` in supabase/schema.sql, whenever
 * the code starts needing something new from the database. The admin shows a
 * banner when the database is behind, instead of pages crashing.
 */
export const SCHEMA_VERSION = 3;

export interface CommerceRepo {
  readonly kind: "memory" | "supabase";
  /** The database's schema version. 0 when it predates versioning. */
  schemaVersion(): Promise<number>;

  /** People allowed into the admin, beyond the owners named in ADMIN_EMAILS. */
  listTeam(): Promise<TeamMember[]>;
  getTeamMember(email: string): Promise<TeamMember | null>;
  saveTeamMember(email: string, role: AdminRole): Promise<TeamMember>;
  removeTeamMember(email: string): Promise<void>;

  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;

  listEvents(opts?: { publishedOnly?: boolean }): Promise<EventRecord[]>;
  getEvent(id: string): Promise<EventRecord | null>;
  getEventBySlug(slug: string): Promise<EventRecord | null>;
  saveEvent(input: EventInput): Promise<EventRecord>;

  listProducts(opts?: {
    kind?: ProductKind;
    eventId?: string;
    /** Merch with no event: the shop catalogue. */
    shopOnly?: boolean;
    activeOnly?: boolean;
  }): Promise<Product[]>;
  getProduct(id: string): Promise<Product | null>;
  getProductBySlug(slug: string): Promise<Product | null>;
  /** ATOMIC. Saves the product and syncs its variants in one go. */
  saveProduct(input: ProductInput): Promise<Product>;

  /**
   * ATOMIC. Releases lapsed reservations, then takes stock for every line and
   * writes the order, or does nothing at all.
   */
  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
  getOrder(id: string): Promise<OrderDetail | null>;
  attachCheckout(orderId: string, provider: string, providerRef: string): Promise<void>;
  /** ATOMIC. pending -> expired for one order, stock returned. */
  releaseOrder(orderId: string): Promise<void>;
  /** ATOMIC. pending -> expired for every lapsed order, stock returned. */
  expireOrders(now?: string): Promise<number>;
  /** Audit log. Returns false if this provider event id was seen before. */
  recordPaymentEvent(event: PaymentEventRecord): Promise<boolean>;
  /** ATOMIC and idempotent. Issues one ticket per ticket unit. */
  markOrderPaid(input: {
    orderId: string;
    paymentRef: string;
    ticketCodes: string[];
    now?: string;
  }): Promise<MarkPaidResult>;
  /** ATOMIC and idempotent. Voids tickets and returns stock. */
  markOrderRefunded(input: {
    orderId: string;
    refundRef: string;
    note?: string;
    now?: string;
  }): Promise<MarkRefundedResult>;
  flagOrder(orderId: string, attention: string | null): Promise<void>;

  getTicket(code: string): Promise<TicketDetail | null>;
  /** ATOMIC. A ticket checks in once; later scans report the first one. */
  checkInTicket(code: string, by: string, now?: string): Promise<CheckInResult>;

  joinWaitlist(input: WaitlistInput): Promise<"joined" | "already">;
  /** Everyone waiting, oldest first. Pass a product to narrow it. */
  listWaiting(opts?: { productId?: string }): Promise<Waiter[]>;
  /** Records that these people were told. Returns how many rows changed. */
  markWaitlistNotified(productId: string, emails: string[], now?: string): Promise<number>;

  getStats(): Promise<Stats>;
  listOrders(opts?: { limit?: number; attentionOnly?: boolean }): Promise<OrderSummary[]>;
  listGuests(opts?: { eventId?: string; q?: string }): Promise<Guest[]>;
  listFans(): Promise<Fan[]>;
}
