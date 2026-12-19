// Domain types for the order system. One model sells tickets and merch.
// Money is always an integer in minor units (kobo, pence) plus a currency code.
// Timestamps are ISO-8601 strings.

export type ProductKind = "ticket" | "merch";
export type ProductStatus = "draft" | "active" | "archived";
export type EventStatus = "draft" | "published";
export type OrderStatus = "pending" | "paid" | "expired" | "refunded";
export type TicketStatus = "valid" | "void";

export type DeliveryZone = { country: string; feeMinor: number };

/** owner: everything. door: the scanner and the guest list, nothing else. */
export type AdminRole = "owner" | "door";

export type TeamMember = { email: string; role: AdminRole; createdAt: string };

export type Settings = {
  shopVisible: boolean;
  /** One currency for the whole shop. Products are created in it. */
  currency: string;
  /** Countries merch can be delivered to, with a flat fee each. */
  delivery: DeliveryZone[];
};

export type EventRecord = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  /** null until the client confirms the date. */
  startsAt: string | null;
  timezone: string;
  venue: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  status: EventStatus;
  /** Open questions for the client. Publishing is blocked while this is set. */
  clientTodo: string | null;
  createdAt: string;
};

export type EventInput = Omit<EventRecord, "id" | "createdAt"> & { id?: string };

export type Variant = {
  id: string;
  productId: string;
  name: string;
  stock: number;
  sortOrder: number;
};

export type Product = {
  id: string;
  kind: ProductKind;
  slug: string;
  name: string;
  description: string;
  priceMinor: number;
  currency: string;
  /** Units available right now. Ignored when the product has variants. */
  stock: number;
  maxPerOrder: number;
  status: ProductStatus;
  /** Tickets: the event. Merch: set = collect at that event, null = shop item. */
  eventId: string | null;
  photos: string[];
  variants: Variant[];
  createdAt: string;
};

export type VariantInput = { id?: string; name: string; stock: number };

export type ProductInput = Omit<Product, "id" | "createdAt" | "variants"> & {
  id?: string;
  variants: VariantInput[];
};

export type Customer = {
  id: string;
  email: string;
  name: string;
  phone: string;
  city: string;
  country: string;
  instagram: string;
  marketingConsent: boolean;
  consentAt: string | null;
  createdAt: string;
};

export type CustomerInput = {
  email: string;
  name: string;
  phone: string;
  city: string;
  country?: string;
  instagram?: string;
  marketingConsent: boolean;
};

export type Shipping = {
  address: string;
  city: string;
  postcode: string;
  country: string;
};

export type OrderItem = {
  id: string;
  productId: string;
  variantId: string | null;
  kind: ProductKind;
  name: string;
  variantName: string | null;
  unitPriceMinor: number;
  quantity: number;
};

export type Ticket = {
  id: string;
  code: string;
  orderId: string;
  eventId: string;
  productId: string;
  holderName: string;
  status: TicketStatus;
  checkedInAt: string | null;
  checkedInBy: string | null;
  createdAt: string;
};

export type Order = {
  id: string;
  number: string;
  status: OrderStatus;
  customerId: string;
  eventId: string | null;
  currency: string;
  subtotalMinor: number;
  deliveryMinor: number;
  totalMinor: number;
  shipping: Shipping | null;
  /** Stock is held for a pending order until this moment. */
  reservedUntil: string;
  provider: string | null;
  providerRef: string | null;
  paymentRef: string | null;
  refundRef: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  /** Set when a human needs to look at this order (wrong amount, late payment). */
  attention: string | null;
  createdAt: string;
};

export type OrderDetail = Order & {
  customer: Customer;
  items: OrderItem[];
  tickets: Ticket[];
};

export type OrderSummary = Order & {
  customerName: string;
  customerEmail: string;
  itemSummary: string;
};

export type TicketDetail = Ticket & {
  productName: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  /** Merch bought in the same order, to hand over at the door. */
  addOns: string;
  event: EventRecord;
};

export type Guest = {
  ticketCode: string;
  holderName: string;
  email: string;
  phone: string;
  city: string;
  instagram: string;
  productName: string;
  eventId: string;
  status: TicketStatus;
  checkedInAt: string | null;
  orderId: string;
  orderNumber: string;
  addOns: string;
};

export type Fan = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  instagram: string;
  marketingConsent: boolean;
  consentAt: string | null;
  source: "buyer" | "waitlist" | "both";
  /** Names of the items this person asked to hear about. */
  waitingFor: string[];
  paidOrders: number;
  createdAt: string;
};

export type EventStats = {
  eventId: string;
  title: string;
  status: EventStatus;
  sold: number;
  checkedIn: number;
  left: number;
  waitlist: number;
};

export type Stats = {
  moneyIn: { currency: string; amountMinor: number }[];
  paidOrders: number;
  ticketsSold: number;
  fans: number;
  events: EventStats[];
};

// ---- checkout ---------------------------------------------------------------

export type PricedLine = {
  productId: string;
  variantId: string | null;
  kind: ProductKind;
  name: string;
  variantName: string | null;
  unitPriceMinor: number;
  quantity: number;
};

export type CreateOrderInput = {
  number: string;
  customer: CustomerInput;
  eventId: string | null;
  currency: string;
  lines: PricedLine[];
  subtotalMinor: number;
  deliveryMinor: number;
  totalMinor: number;
  shipping: Shipping | null;
  reserveMinutes: number;
  ipHash: string | null;
  now?: string;
};

export type CreateOrderResult =
  | { ok: true; order: OrderDetail }
  | {
      ok: false;
      reason: "out_of_stock" | "unavailable" | "rate_limited";
      productId?: string;
    };

export type MarkPaidResult = {
  /**
   * paid: this call moved the order to paid and issued tickets.
   * already_paid: nothing changed (safe replay).
   * sold_out: the reservation had lapsed and the stock is gone. Refund.
   * not_payable: the order was already refunded, or does not exist.
   */
  result: "paid" | "already_paid" | "sold_out" | "not_payable";
  order: OrderDetail | null;
};

export type MarkRefundedResult = {
  result: "refunded" | "already_refunded" | "not_refundable";
  order: OrderDetail | null;
};

export type CheckInResult = {
  result: "ok" | "already" | "void" | "not_found";
  ticket: TicketDetail | null;
};

export type PaymentEventRecord = {
  id: string;
  provider: string;
  orderId: string | null;
  type: string;
  amountMinor: number | null;
  currency: string | null;
  outcome: string;
};

/** One person waiting on one item. `notifiedAt` is set once they are told. */
export type Waiter = {
  productId: string;
  productName: string;
  email: string;
  name: string;
  joinedAt: string;
  notifiedAt: string | null;
};

export type WaitlistInput = {
  productId: string;
  customer: CustomerInput;
  now?: string;
};
