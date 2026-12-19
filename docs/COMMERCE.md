# Commerce

One order system for ipheclan.com. It sells event tickets now and merch later, and every buyer and waitlister lands in a fan list Iphe owns.

## How it works

**The flow.** `/events/[slug]` shows the countdown and live spots left. "Get your ticket" goes to `/checkout`, a guest form (name, email, phone or WhatsApp, city, optional Instagram, optional merch to collect at the event, optional marketing tick). Submitting it creates a `pending` order and takes the stock in the same database transaction, then sends the buyer to the payment provider. The provider calls `/api/payments/webhook`; a valid payment turns the order `paid`, issues one ticket per seat, and emails the buyer. The buyer lands on `/o/[id]` and opens `/t/[code]`, the ticket with its QR code and a story-sized share card.

**Stock.** A unit is reserved the moment checkout starts and held for 15 minutes. Unpaid orders become `expired` and their stock goes back. There is no cron job: expiry runs at the start of every checkout and before every availability read. The reservation is a single conditional `UPDATE ... WHERE stock >= qty`, backed by a `check (stock >= 0)` constraint, so two people cannot buy the last ticket.

**Money rules.**
- Prices are computed on the server from the database. Nothing the browser sends is trusted for an amount.
- Webhooks are signature-checked against the raw body. A bad signature gets 401 and changes nothing.
- The same webhook twice is safe: an order only moves `pending → paid` once, so there is one set of tickets and one email.
- A payment for the wrong amount or currency does not mark the order paid. It is flagged and shows under "Needs you" on the admin home.
- A payment that arrives after the hold expired re-reserves the stock if any is left. If not, it is refunded automatically, or flagged if the refund fails.
- Order states: `pending`, `paid`, `expired`, `refunded`. Refunding voids the tickets and returns the stock.

**Where things live.**

| Thing | Place |
|---|---|
| Business logic | `src/lib/commerce/service.ts` |
| Storage contract | `src/lib/commerce/repo/types.ts` (`CommerceRepo`) |
| In-memory store (dev, tests) | `src/lib/commerce/repo/memory.ts` |
| Supabase store | `src/lib/commerce/repo/sql.ts`: every method is one call to a Postgres function in `supabase/schema.sql` |
| Payment contract and mock | `src/lib/commerce/payments/` |
| Env vars | `src/lib/commerce/env.ts`, names in `.env.example` |
| Admin sign-in | `src/lib/commerce/auth.ts` |
| Tests | `tests/commerce/` (`npm test`) |

The tests run every money path twice: once against the in-memory store and once against the real `schema.sql` loaded into PGlite, an in-process Postgres. So the SQL you paste is the SQL that was tested.

## Run it locally, no accounts

```bash
COMMERCE_DEMO=1 npm run dev
```

With no env vars the app uses the in-memory store (wiped on restart), the mock payment page, and prints emails to the terminal. `COMMERCE_DEMO=1` adds a published "Demo Night" with 3 tickets and some sample merch.

1. `/events/demo-night` → buy a ticket. The mock pay page offers: pay, pay with the webhook sent twice, pay the wrong amount, fail.
2. Buy the remaining tickets, and the page switches to the waitlist form.
3. `/admin` → "Continue as admin" (only offered when no database is connected and not in production) → Door. Scan the ticket QR or search by name. A second scan says who was let in and when.

Without `COMMERCE_DEMO` the only event is the unpublished Lagos draft, so the public pages show nothing.

## Going live

1. **Database.** Paste `supabase/schema.sql` into the Supabase SQL editor. It is safe to run again. Then in Project Settings → API → Exposed schemas, add `ipheclan`. Without that step every call fails.
2. **Admin user.** In Supabase Auth, create a user (email + password) for each admin. Keep public sign-ups off. Put the same emails in `ADMIN_EMAILS`.
3. **Env vars** in Vercel, from `.env.example`: `SITE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_SECRET`, `ADMIN_EMAILS`, then `RESEND_API_KEY` and `EMAIL_FROM` once the sending domain is verified.
4. **Payment provider.** See below. Until one is set, production checkout is closed and the event page shows "Opening soon" with the waitlist form.
5. **Event.** In `/admin` → Setup, fill in the Lagos draft, set the ticket price and stock, set the ticket to Active, clear the open-questions note, then flip the switch. The switch refuses to publish while anything is missing.

Access is server-side only. Row level security is on for every table with no policies, and the functions are granted to `service_role` alone, so the anon key can read nothing.

## Adding the real payment provider

1. Create `src/lib/commerce/payments/<name>.ts` exporting a class that implements `PaymentProvider` from `./types.ts`:
   - `createCheckout(request)` → start a hosted checkout for `amountMinor` / `currency`, pass `orderId` through as metadata, set the provider's expiry to `expiresAt`, return `{ url, providerRef }`.
   - `verifyWebhook(rawBody, headers)` → check the signature on the raw body (throw `WebhookSignatureError` if wrong), then map the provider's event to a `PaymentEvent` with the amount the provider says moved. Return `null` for events we ignore.
   - `refund(request)` → refund `paymentRef`, return `{ refundRef }`.
2. Add a `case "<name>"` in `getPaymentProvider()` in `src/lib/commerce/payments/index.ts`, and read its keys in `env.ts`.
3. Add the key names to `.env.example`, set them and `PAYMENT_PROVIDER=<name>` in Vercel.
4. In the provider's dashboard, point the webhook at `https://ipheclan.com/api/payments/webhook`.
5. Make one real payment and one refund in the provider's test mode before the event goes live.

No other file should mention the provider. The mock is never used on the live Vercel deployment, even if `PAYMENT_PROVIDER=mock` is set there by mistake.

## The /live overlay

`/live` is a transparent page showing only the spots-left number, for OBS or a TikTok Live browser source.

- `/live` next published event
- `/live?event=<slug>` a specific event
- `/live?label=1` adds "Spots left" under the number
- `/live?color=EAFE07` number colour as hex

## Known limits

- **Not yet tested against a live Supabase project.** The SQL is proven through PGlite, but the Supabase client calls, Auth sign-in and photo uploads to Storage have only been exercised through their local fallbacks. Do a full buy, refund and photo upload on a preview deployment first.
- The shop is "buy now", one product per order. There is no cart.
- The stock field in admin is the number left right now. Saving it overwrites the current value, so avoid editing it mid-rush.
- The door scanner needs a connection. For a venue with poor signal, export the guest list CSV beforehand as a paper fallback.
- Abuse protection is a honeypot field and a limit of 3 open holds per IP. There is no CAPTCHA.
- A failed confirmation email is not retried. The order page shows the ticket regardless, and admin can resend from the order screen.
- Currency is per product; one order cannot mix currencies.

## Still needed from the client

- Event date and start time, venue name and address, capacity, ticket price and currency, and the maximum tickets per order.
- Which country his bank account is in. That decides the payment provider.
- A sending address on ipheclan.com for ticket emails, and access to DNS to verify it with Resend.
- The email address(es) that should have admin access.
- Who the data controller is (his legal name or company, and a contact address) for `/privacy`, how long buyer data is kept, and a legal read of that page before it goes public. It is written for UK GDPR and the Nigeria Data Protection Act 2023 but has not been reviewed by a lawyer.
- Refund policy and any minimum age or guardian rule for the event.
- Merch: items, sizes, prices, stock, photos, and which countries he will post to and at what fee.
- Whether the shared Supabase project's region is acceptable for holding the fan list.
