import { isProduction } from "./env";
import type { CommerceRepo } from "./repo/types";

/** Mirrored in supabase/seed-merch.sql. Keep the two in step. */
export const SHELF: { slug: string; name: string; description: string; priceMinor: number; maxPerOrder: number; sizes?: string[] }[] = [
  // Prices are starting points in line with Lagos creator merch, for the
  // client to change. Stock is 0, so nothing can be bought until he sets it.
  { slug: "clan-wristband", name: "Clan Wristband", description: "", priceMinor: 250_000, maxPerOrder: 4 },
  { slug: "clan-keyholder", name: "Clan Keyholder", description: "", priceMinor: 400_000, maxPerOrder: 4 },
  { slug: "signed-photocard", name: "Signed Photocard", description: "Signed by Iphe.", priceMinor: 600_000, maxPerOrder: 2 },
  { slug: "sticker-pack", name: "Sticker Pack", description: "", priceMinor: 300_000, maxPerOrder: 4 },
  { slug: "clan-tote", name: "Clan Tote Bag", description: "", priceMinor: 1_200_000, maxPerOrder: 2 },
  { slug: "clan-tee", name: "Clan Tee", description: "Oversized T-shirt.", priceMinor: 2_500_000, maxPerOrder: 2, sizes: ["S", "M", "L", "XL"] },
];

/**
 * Seeds the in-memory store with the Lagos meet and greet, using the facts
 * the client confirmed. supabase/schema.sql seeds the same event as an empty
 * draft; on the real database the details are entered in the admin.
 *
 * With COMMERCE_DEMO=1 it also adds obviously fake, published sample data so
 * the whole flow can be clicked through locally. That never reaches Supabase.
 */
export async function seedMemory(repo: CommerceRepo, opts: { demo: boolean }) {
  const draft = await repo.saveEvent({
    slug: "lagos-meet-and-greet",
    title: "Meet & Greet · Lagos",
    summary: "One afternoon. Fifty people. Iphe in the room, not on a screen.",
    description:
      "Everyone who comes leaves with a wristband, stickers, a keyholder and a signed photocard.\n\nT-shirts are on sale on the day.",
    // Confirmed by the client on 7 December 2026.
    startsAt: "2026-12-27T12:00:00.000Z", // 1:00 pm in Lagos
    timezone: "Africa/Lagos",
    venue: "Severe Nature Store",
    address: "2 Alexander Ave, Ikoyi",
    city: "Lagos",
    country: "NG",
    // Live on a dev machine so the flow can be clicked through; a draft
    // anywhere real, where publishing is the admin's decision.
    status: isProduction() ? "draft" : "published",
    clientTodo: null,
  });
  await repo.saveProduct({
    kind: "ticket",
    slug: "lagos-meet-and-greet-ticket",
    name: "Meet & Greet ticket",
    description: "",
    priceMinor: 1_000_000,
    currency: "NGN",
    stock: 50,
    maxPerOrder: 1,
    status: isProduction() ? "draft" : "active",
    eventId: draft.id,
    photos: [],
    variants: [],
  });

  // The merch the client listed on 7 December, as empty shelves: a starting
  // price, no stock, no photo. The shop shows each one as "Out of stock" with
  // a mock-up until the admin fills in the real photo, sizes, price and count. The shop
  // itself stays hidden until its switch is turned on in Setup.
  for (const item of SHELF) {
    await repo.saveProduct({
      kind: "merch",
      slug: item.slug,
      name: item.name,
      description: item.description,
      priceMinor: item.priceMinor,
      currency: "NGN",
      stock: 0,
      maxPerOrder: item.maxPerOrder,
      status: "active",
      eventId: null,
      photos: [],
      variants: (item.sizes ?? []).map((name) => ({ name, stock: 0 })),
    });
  }

  if (!opts.demo) return;

  const demo = await repo.saveEvent({
    slug: "demo-night",
    title: "Demo Night",
    summary: "Sample data for testing the order flow. Not a real event.",
    description:
      "This event exists only on this machine, to test buying a ticket, selling out, the waitlist and the door.\n\nNothing here is real: not the date, not the venue, not the price.",
    startsAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    timezone: "Africa/Lagos",
    venue: "Demo Venue",
    address: "1 Example Street",
    city: "Lagos",
    country: "NG",
    status: "published",
    clientTodo: null,
  });
  await repo.saveProduct({
    kind: "ticket",
    slug: "demo-night-ticket",
    name: "Demo ticket",
    description: "",
    priceMinor: 1_500_000,
    currency: "NGN",
    stock: 3,
    maxPerOrder: 2,
    status: "active",
    eventId: demo.id,
    photos: [],
    variants: [],
  });
  await repo.saveProduct({
    kind: "merch",
    slug: "demo-event-tee",
    name: "Demo tee",
    description: "Sample add-on, collected at the event.",
    priceMinor: 1_200_000,
    currency: "NGN",
    stock: 0,
    maxPerOrder: 2,
    status: "active",
    eventId: demo.id,
    photos: [],
    variants: [
      { name: "S", stock: 2 },
      { name: "M", stock: 3 },
      { name: "L", stock: 0 },
    ],
  });
  await repo.saveProduct({
    kind: "merch",
    slug: "demo-hoodie",
    name: "Demo hoodie",
    description: "Sample shop item. Heavyweight, boxy fit.",
    priceMinor: 3_500_000,
    currency: "NGN",
    stock: 0,
    maxPerOrder: 2,
    status: "active",
    eventId: null,
    photos: [],
    variants: [
      { name: "M", stock: 4 },
      { name: "L", stock: 2 },
      { name: "XL", stock: 0 },
    ],
  });
  await repo.saveProduct({
    kind: "merch",
    slug: "demo-cap",
    name: "Demo cap",
    description: "Sample shop item with no sizes.",
    priceMinor: 900_000,
    currency: "NGN",
    stock: 0,
    maxPerOrder: 4,
    status: "active",
    eventId: null,
    photos: [],
    variants: [],
  });
  await repo.updateSettings({
    delivery: [
      { country: "NG", feeMinor: 300_000 },
      { country: "GB", feeMinor: 2_500_000 },
    ],
  });
}
