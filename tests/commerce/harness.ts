import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { MockPaymentProvider } from "@/lib/commerce/payments/mock";
import { MemoryRepo } from "@/lib/commerce/repo/memory";
import { SqlRepo } from "@/lib/commerce/repo/sql";
import type { CommerceRepo } from "@/lib/commerce/repo/types";
import type { Deps } from "@/lib/commerce/service";
import type { CustomerInput, OrderDetail, PaymentEvent } from "./types";

/**
 * The money-path tests run twice: once against the in-memory store, and once
 * against a real Postgres (PGlite, in-process) loaded with supabase/schema.sql.
 * The second run is what proves the SQL the client pastes into Supabase.
 */
export const BACKENDS: { name: string; make: () => Promise<CommerceRepo> }[] = [
  { name: "memory store", make: async () => new MemoryRepo() },
  {
    name: "Postgres (supabase/schema.sql)",
    make: async () => {
      const db = new PGlite();
      // Supabase has these roles; the schema's grants are written for them.
      await db.exec("create role anon; create role authenticated; create role service_role;");
      await db.exec(readFileSync("supabase/schema.sql", "utf8"));
      return new SqlRepo(async (fn, payload) => {
        const res = await db.query<{ r: unknown }>(
          `select ipheclan.${fn}($1::jsonb) as r`,
          [JSON.stringify(payload)]
        );
        return res.rows[0]?.r ?? null;
      });
    },
  },
];

export const START = new Date("2026-12-01T12:00:00.000Z");

export function makeWorld(repo: CommerceRepo) {
  let now = START;
  const provider = new MockPaymentProvider("test-secret", "http://test.local");
  const paid: OrderDetail[] = [];
  const deps: Deps = {
    repo,
    provider,
    siteUrl: "http://test.local",
    onPaid: async (order) => {
      paid.push(order);
    },
    now: () => now,
  };
  return {
    deps,
    provider,
    paid,
    advanceMinutes(minutes: number) {
      now = new Date(now.getTime() + minutes * 60_000);
    },
    now: () => now,
  };
}

/** A published event a week out, with one ticket type. */
export async function seedEvent(
  repo: CommerceRepo,
  opts: { stock: number; priceMinor?: number; maxPerOrder?: number }
) {
  const tag = randomUUID().slice(0, 8);
  const event = await repo.saveEvent({
    slug: `event-${tag}`,
    title: `Test event ${tag}`,
    summary: "",
    description: "",
    startsAt: new Date(START.getTime() + 7 * 86_400_000).toISOString(),
    timezone: "Africa/Lagos",
    venue: "Test venue",
    address: null,
    city: "Lagos",
    country: "NG",
    status: "published",
    clientTodo: null,
  });
  const ticket = await repo.saveProduct({
    kind: "ticket",
    slug: `ticket-${tag}`,
    name: "Entry",
    description: "",
    priceMinor: opts.priceMinor ?? 2_500_000,
    currency: "NGN",
    stock: opts.stock,
    maxPerOrder: opts.maxPerOrder ?? 2,
    status: "active",
    eventId: event.id,
    photos: [],
    variants: [],
  });
  return { event, ticket };
}

export function buyer(name: string): CustomerInput {
  return {
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    phone: "+2348000000000",
    city: "Lagos",
    country: "NG",
    instagram: "",
    marketingConsent: true,
  };
}

export function paymentFor(order: OrderDetail, over: Partial<PaymentEvent> = {}): PaymentEvent {
  return {
    id: `evt_${randomUUID()}`,
    type: "payment.succeeded",
    orderId: order.id,
    amountMinor: order.totalMinor,
    currency: order.currency,
    paymentRef: `pay_${order.number}`,
    ...over,
  };
}
