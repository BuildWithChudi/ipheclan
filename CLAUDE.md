# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Marketing / fan-hub site for **Iphe** (Iphe Afolabi), a UK content creator, live at https://ipheclan.com. Built and maintained by the studio **Greyform** (https://www.greyform.org) for the client. Four static marketing routes (`/`, `/about`, `/work`, `/clan`) plus a commerce system (events, tickets, shop, admin) described under "Commerce" below and in `docs/COMMERCE.md`. Motion is the product: smooth scroll, custom cursor, magnetic elements, page-transition overlay, video heroes.

`README.md` is thorough and current. Read it for the long-form version of anything below.

## Commands

```bash
npm install
npm run dev      # next dev on :3000
npm run build    # next build, then postbuild runs next-sitemap
npm run start    # serve the production build
npm run lint     # next lint (ESLint 8, next/core-web-vitals)
npx tsc --noEmit # type-check only (strict mode)
npm test         # vitest: commerce money paths, memory store + real schema.sql in PGlite
COMMERCE_DEMO=1 npm run dev   # dev with sample event/merch, mock payments, no accounts
```

- Tests cover the commerce money paths only (`tests/commerce/`). There are no UI tests: verification is lint + type-check + tests + build, then looking at the page in a browser.
- `npm run build` rewrites `public/sitemap.xml` with a fresh `lastmod`, so a build leaves that committed file modified. Don't commit that diff unless routes changed.
- The marketing site needs no environment variables; CDN account names and media IDs are literal constants. Commerce env vars are listed in `.env.example` and read only in `src/lib/commerce/env.ts`. Secrets live in `.env.local`, never in the repo, and none are `NEXT_PUBLIC`.
- `main` auto-deploys to Vercel. Anything pushed to `main` is live.

## Stack and version sensitivity

Next.js 14 App Router, React 18, TypeScript strict, Tailwind 3, Framer Motion 11, GSAP 3 + `@gsap/react`, Lenis, lucide-react, `clsx`. Path alias `@/*` → `src/*`.

Do not bump Next, React, Framer Motion, GSAP, or Lenis as a side effect of other work. The motion stack is tightly coupled; a major bump is its own task with a full visual pass over all four routes on desktop and touch.

## Architecture

**The marketing routes are fully static.** No CMS or data fetching; all copy, links, and stats are constants at the top of the component that renders them. Everything dynamic (route handlers, server actions, database, auth) belongs to commerce and is described in its own section.

**Page shape.** Every route is a server component in `src/app/<route>/page.tsx` that exports `metadata` and renders an ordered list of sections inside `<main className="bg-bg">`. Each section is a self-contained `"use client"` component owning its own copy, layout, and motion. Home sections live in `src/components/sections/*.tsx`; other routes in `src/components/sections/{about,work,clan}/`. To add, remove, or reorder a section, edit the JSX list in the page file.

**Global chrome** is assembled in `src/components/SiteChrome.tsx` (rendered by `src/app/layout.tsx`), in this nesting:

```
MotionProvider (Framer reducedMotion="user")
  Loader            one-time "IPHE" intro, gated by sessionStorage "iphe-loaded"
  SmoothScroll      Lenis, driven by gsap.ticker; off on touch + reduced motion
    Cursor          ssr:false dynamic import
    Nav
    PageTransition  wraps {children}
    Footer
Grain, Credit, Analytics, SpeedInsights, JSON-LD
```

`/admin` and `/live` are **bare paths** (`isBarePath` in `src/lib/chrome.ts`): `SiteChrome` renders them with no loader, nav, footer, Lenis, page transition, custom cursor or grain, inside a `.native-cursor` wrapper that restores the system cursor. `PageTransition` also skips links to bare paths. Admin UI therefore needs no `data-cursor` attributes.

Fixed-layer z-index ladder: Grain `40` → Nav `50` → PageTransition `100` → Loader `200` → Cursor `9999`. New overlays must slot into this deliberately.

**Shared primitives** (`src/components/`): `MagneticCTA` is the standard button/link (polymorphic: `href` → `<Link>` or external `<a target=_blank>`, otherwise `<button>`; variants `primary` | `ghost`). `Magnetic` wraps anything to pull it toward the pointer (`block` prop for grid cards). `HeroBackground` is the video hero used by all four page heroes.

### Adding a route

A new route needs touching in several places, none of which are discovered automatically:

1. `src/app/<route>/page.tsx` with `metadata` (title, description, `alternates.canonical`, openGraph, twitter), following `work/page.tsx`.
2. `src/app/<route>/opengraph-image.tsx` calling `ogCard()` from `src/lib/og.tsx` (edge runtime).
3. `titleFor()` in `src/components/PageTransition.tsx`, otherwise the transition panel shows a blank title.
4. `links` in `Nav.tsx` and `NAV_LINKS` in `Footer.tsx`.
5. `priorityMap` in `next-sitemap.config.js`.
6. If it has a video hero, a clip mix in `HERO_CLIPS` (`src/lib/cloudinary.ts`).

### Navigation interception

`PageTransition` installs a capture-phase click listener on `document`, intercepts same-origin `<a href>` clicks, prefetches the page, closes the panel over 600ms, then calls `router.push`. The panel stays closed until the pathname has actually changed (never on a fixed timer, or slow database pages show the old page again), then lifts; a thin running line appears if that takes over a second, and it gives up after 10s. It deliberately skips `#hash`, `mailto:`, `tel:`, `target=_blank`, `download`, modified clicks, and same-path links. Consequences: in-page anchors (e.g. `#contact` on `/work`) work natively, and programmatic `router.push` calls elsewhere get no transition.

## Media pipeline

Do not add media to `public/`. It holds only favicons, the static OG fallback, and social icons.

**Images → ImageKit.** `src/lib/imagekit.ts`. Use `next/image` with `loader={imagekitLoader}` and a `src` relative to the base, e.g. `images/foo.jpg`.
- `IK_BASE` must keep the `/greyform` segment (`ik.imagekit.io/chewdee/greyform/ipheclan/public/content`). Without it every image 404s.
- Paths are case-sensitive on the CDN (one file is `.JPG`).
- The Nav logo is a raw `<img>` with a hardcoded ImageKit URL and transforms, not the loader.
- Any new image host must be added to `images.remotePatterns` in `next.config.mjs`.

**Video → Cloudinary.** `src/lib/cloudinary.ts`. Source uploads are `.mov` and are never served raw. `clVideo(publicId, version, opts)` builds a width-capped H.264 mp4 URL; `clPoster(...)` pulls the first frame as an image. Clips are registered twice in that file: `REELS` (reel strip, with caption + alt) and `CLIP` (short keys used to compose `HERO_CLIPS` per page). A new clip needs its Cloudinary public ID and version string. The featured centrepiece clip is a separate constant in `FeaturedVideo.tsx`.
- Hero clips are grayscale via `extra: ["e_grayscale"]`; full colour is reserved for the featured video and the reel strip.
- Derived transforms are generated on first request. After adding a clip or changing a transform, request the new URLs once (curl) before launch so the first visitor doesn't wait on a cold transcode.

**Video loading contract.** Every video on the site follows the same rules; new video must too:
- No `src` on the `<video>` until it is needed (near viewport, or armed after paint). Poster always renders.
- Play only while on screen; pause when off screen.
- Skip autoplay on `prefers-reduced-motion` and `navigator.connection.saveData` (hero also skips on 2g).
- `onError` drops back to the poster.
- `muted loop playsInline`, `preload="none"` (or `metadata`).

`ReelWall.tsx` (`ReelCard`) is the reference implementation for in-flow video. `HeroBackground.tsx` is the reference for backgrounds: its first poster is server-rendered, preloaded with high priority, and is the page's LCP element; videos arm 700ms after paint and crossfade on a 7s cycle.

## Rules that have caused real bugs

**Hero sections need `isolate`.** `HeroBackground` is `absolute inset-0 -z-10`. The parent `<section>` must have `relative isolate`, or the negative-z layer paints behind the opaque `bg-bg` on `<main>` and the hero looks solid black while the video plays invisibly.

**GSAP ScrollTrigger lifecycle.** For any component using ScrollTrigger:
- `gsap.registerPlugin(ScrollTrigger)` at module scope, not inside the `useGSAP` callback.
- Use `useGSAP(() => {...}, { scope: ref })`, guard refs (`if (!ref.current) return`), bail on reduced motion.
- Return a cleanup that kills the instance: `tween.scrollTrigger?.kill(); tween.kill()`.

Leaked triggers crash a later `ScrollTrigger.refresh()` on client-side re-navigation (`TypeError ... reading 'end'`), and `reactStrictMode` double-mounting makes it worse. `Hero.tsx`, `Intro.tsx`, and `FeaturedVideo.tsx` follow this pattern. `SocialProof.tsx` and `about/Story.tsx` follow it too. `SocialProof` server-renders the real follower numbers and only animates the count-up on the client; never render a placeholder `0` in the HTML.

**Loader failsafes.** The loader element must keep `id="intro-loader"`. A `<noscript>` style and a 5s inline script in the layout both target that id so the site is never stuck behind the cover if JS or hydration fails.

**Rendering bugs need a real browser.** curl and SSR output miss client-side problems (invisible video, failed CDN requests, hydration errors). Check in a browser, or drive headless Chrome and capture failed requests, >=400 responses, page errors, and a screenshot.

## Motion conventions

- **Framer Motion** for entrance reveals and component motion (`whileInView` with `viewport={{ once: true }}`, or `useInView` + `animate`). **GSAP ScrollTrigger** only for scroll-scrubbed effects.
- Standard reveal: `initial={{ opacity: 0, y: 20–40 }}`, duration 0.6–0.9, ease `[0.22, 1, 0.36, 1]`, small staggered delays. Full-screen covers (Loader, PageTransition) use `[0.76, 0, 0.24, 1]`.
- Pointer-driven effects are gated by `window.matchMedia("(hover: none), (pointer: coarse)")` (touch → skip). Reduced motion is checked with `(prefers-reduced-motion: reduce)`. Use these exact queries so behaviour stays consistent.
- **Cursor protocol:** every interactive element needs `data-cursor="hover"` (cursor enlarges) or `data-cursor="watch"` (enlarges with a WATCH label, for video). The native cursor is hidden by `globals.css` on fine-pointer devices, so an interactive element without the attribute gives no hover feedback at all.

## Design language

Editorial, dark, brutalist. Tailwind colours are CSS variables (`--c-bg`, `--c-fg`, ...) defined in `globals.css` under `:root`; `tailwind.config.ts` only points at them. Raw hex copies remain in `src/lib/og.tsx`, the share card and emails. The admin's light theme overrides the same variables under `[data-theme="light"]` (cookie `iphe_admin_theme`, set by `components/admin/ThemeToggle.tsx`); nothing public carries that attribute.

| Token | Value | Use |
|---|---|---|
| `bg` | `#0A0A0A` | background |
| `fg` | `#FAFAFA` | foreground |
| `muted` | `#8C8C8C` | labels. Was `#6B6B6B`, which failed contrast at label size. For body copy under a heading use `text-fg/65` |
| `surface` | `#0E0E0E` | cards, tickets |
| `ink` | `#0A0A0A` | text on the accent, in both themes |
| `accent` | `#EAFE07` | acid yellow, used sparingly |
| `line` | `#1A1A1A` | hairline borders |
| `danger` | `#FF5A47` | functional only: form errors, door "stop" state, refund button. Tailwind only, not mirrored |

- **Accent discipline:** yellow appears on the primary CTA, a few hover states, and the "sound on" indicator. Do not spread it.
- **Fonts:** `font-display` (Anton) for oversized uppercase headlines, `font-sans` (Inter) for body, `font-mono` (JetBrains Mono) for labels.
- **Headlines:** `font-display uppercase leading-[0.9] tracking-tight` with an inline fluid size, e.g. `style={{ fontSize: "clamp(3rem, 9vw, 8rem)" }}`, not Tailwind text sizes.
- **Eyebrow labels:** `font-mono text-xs uppercase tracking-widest text-muted`, plain words only ("Featured", "Work with Iphe"). No serial numbers (`· 001`) and no "Chapter · 0N": sections that need an opener use a short rule (`h-px w-12 bg-fg/40`) instead. No em dashes in copy, and no "not just X, but Y" lines.
- **Section rhythm:** `px-6 md:px-10`, `py-24 md:py-32` (or `md:py-40`), content in `mx-auto max-w-7xl`.
- **Images:** grayscale by default and colour on hover, applied only on hover-capable devices (`[@media(hover:hover)]:grayscale`), so touch users see colour.
- **Copy voice:** short, confident, punchy fragments ("Pick a doorway. They all lead to the same room.").

## Content that lives in more than one place

Keep these in sync when the client asks for a change:

| Content | Locations |
|---|---|
| Social profile URLs | `Footer.tsx` `SOCIALS`, `clan/JoinTheClan.tsx` `PLATFORMS`, `layout.tsx` JSON-LD `sameAs` |
| Contact email | `EMAIL` in `Footer.tsx` and in `work/FinalCTA.tsx` |
| Follower stats | `SocialProof.tsx` `stats` (comment says refresh monthly), plus "4M+" in `layout.tsx` description and `lib/og.tsx` |
| Nav links | `Nav.tsx` `links`, `Footer.tsx` `NAV_LINKS` |
| Social icons | `public/icons/mono/<slug>.png` and `public/icons/color/<slug>.{png,svg}`; both needed per platform |
| Year labels | `© 2026` in `Footer.tsx`; `MMXXV` in `error.tsx`, `not-found.tsx`, `FeaturedVideo.tsx` |

## Commerce

Long form: `docs/COMMERCE.md`. The rules that matter when changing it:

**Routes.** Public: `/events`, `/events/[slug]`, `/checkout`, `/o/[id]` (order), `/t/[code]` (ticket, plus `/qr` and `/card` image routes), `/shop`, `/shop/[slug]`, `/live` (transparent spots-left overlay), `/privacy`, `/mock-pay/[id]` (mock provider only). API: `/api/availability`, `/api/payments/webhook`. Admin: `/admin/login`, and under `src/app/admin/(panel)/`: home, `door`, `guests`, `events` (list, publish switch, what each sells), `events/[id]`, `orders` (all, filterable), `orders/[id]`, `shop` (shelf, visibility, delivery), `products/[id]`, `fans`, `team`, `more` (phone-only index); `setup` only redirects to `events`; CSV at `/admin/export/[kind]`. All of them render per request except `/privacy`. Private areas are kept out of search in three places: headers in `next.config.mjs`, `public/robots.txt`, and `exclude` in `next-sitemap.config.js`; a new private route goes in all three.

**Layers.** Pages and server actions (`src/app/actions/commerce.ts`, `src/app/admin/actions.ts`) call `src/lib/commerce/service.ts`, which talks to a `CommerceRepo` (`repo/types.ts`) and a `PaymentProvider` (`payments/types.ts`). `getRepo()` returns the Supabase implementation when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, otherwise a seeded in-memory store on `globalThis`. The whole flow must keep working locally with no env vars.

**Database.**
- Claude cannot run SQL on the Supabase project. Schema changes go in `supabase/schema.sql`, which must stay idempotent (safe to paste again), and the user pastes it.
- Schema `ipheclan` in a shared project. RLS on every table with **no policies**; functions are granted to `service_role` only. Never add an anon policy or a browser-side Supabase client.
- `SqlRepo` (`repo/sql.ts`) is one rpc call per method to a function `ipheclan.<fn>(payload jsonb) returns jsonb`. Anything that must be atomic is done inside that function, not across calls from TypeScript.
- A repo change means three edits: `repo/memory.ts`, `repo/sql.ts`, and the function in `schema.sql`. The tests run against both backends (the SQL through PGlite), so a mismatch fails.
- The Supabase client must keep `cache: "no-store"` on its fetch: Next 14 caches fetches, POST included.
- The seed lives in two places, `src/lib/commerce/seed.ts` and the bottom of `schema.sql`; keep them in step.

**Money invariants** (each has a test in `tests/commerce/money-paths.test.ts`; add one when adding a path):
- Stock is taken atomically when checkout starts (`UPDATE ... WHERE stock >= qty`) and released when the 15-minute hold lapses. Expiry is lazy: it runs at the start of `create_order` and before availability reads. There is no cron.
- Prices and totals are computed on the server from the database.
- Webhooks are verified on the raw body and are idempotent by order state transition, not by remembering event ids. `payment_events` is an audit log only.
- Wrong amount or currency never marks an order paid; it sets `attention` on the order for the admin.
- Order states are `pending`, `paid`, `expired`, `refunded`. Refund voids tickets and returns stock.

**Payments.** No provider is chosen yet. Provider-specific code lives only in `src/lib/commerce/payments/<name>.ts`, registered in `payments/index.ts`. `PAYMENT_PROVIDER` unset means `mock` in dev and `none` (checkout closed) in production; `mock` is forced to `none` on the production Vercel deployment.

**Admin auth.** Supabase Auth password sign-in, then our own HMAC-signed httpOnly cookie (`APP_SECRET`) carrying email and role. Two roles: `owner` (everything) and `door` (scanner and guest list only). Who gets in: emails in `ADMIN_EMAILS` (always owners, the way back in) plus the `ipheclan.team` table, managed in Setup > Team, where an owner adds a person with an email, a starting password and a role (`createLogin()` makes the Supabase Auth user; an email that already has a login in the shared project keeps its existing password). No public sign-up. `requireAdmin()` is owner-only by default; pass `"door"` only where the door role is enough. Every admin page, server action and the export route must call it. The panel layout re-checks the team list on each page load (`stillAdmin`) and sends removed people to `/admin/logout`. With no Supabase env and outside production, `/admin` offers a one-click dev sign-in. `scripts/setup-env.sh` writes `.env.local` from another client repo's shared Supabase keys; it is run by the human, never by an agent.

**Nothing invented goes public.** The real event is seeded as an unpublished draft with a `clientTodo` note (`TODO-CLIENT`). `publishBlockers()` refuses to publish while that note, the date, the venue or an active ticket is missing. Sample data exists only behind `COMMERCE_DEMO=1` and only in the memory store. The shop 404s unless the `shopVisible` setting is on (admins can preview). The shelf holds only what the client has supplied: the two T-shirt designs (`SHELF` in `seed.ts`, mirrored in `supabase/seed-merch.sql`), with pictures in `public/merch/tee-*.webp` (the one allowed exception to "no media in public/") and stock 0. The placeholder items and their Blender mock-ups were removed on 19 Dec 2026 at the client developer's request; do not add products the client has not sent. A product with no photo shows a plain "Iphe" block. The shop list is `ShopIndex`: a sticky picture stage plus a headline-type index on wide screens, one picture per row below `lg`. The waitlist action also accepts shop items, so an unpriced product page collects "tell me when it drops" sign-ups.

**Privacy.** Marketing consent is never pre-ticked and an upsert may only switch it on, never off. If a form starts collecting a new field, update `/privacy` in the same change. Fan data never goes to a third party beyond Supabase, Resend and the payment provider.

**Currency.** Everything is charged in naira. `lib/commerce/currency.ts` guesses a display currency from Vercel's `x-vercel-ip-country` header (cookie `iphe_ccy` overrides it) and fetches rates twice a day from a free open-data CDN; `components/commerce/Currency.tsx` (`CurrencyProvider`, `Money`, `CurrencyPicker`) shows the naira price first and "about £7" after it, always rounded UP. If rates cannot be fetched, prices stay in naira. `DEV_RATES='{"GBP":0.0005}'` fakes rates locally.

**Dropdowns.** Never a bare `<select>`. Use `components/ui/Select.tsx`: a custom, keyboard-operable list for mouse users and the styled native picker on touch (variants `field`, `compact`, `pill`).

**Page furniture.** `/checkout`, `/o`, `/t` and `/mock-pay` get a one-line footer (`isSlimPath`). Nav and footer use `max-w-[85rem]` so their left edge matches page content. Labels are 12px minimum (`text-xs`); do not reintroduce `text-[10px]`/`text-[11px]` on commerce or admin pages. No "Chapter · 01" style eyebrows on commerce pages. The headline naira sign is drawn (`Naira.tsx`) and used only at headline sizes via `<Money display>`. The waitlist needs an email only.

**Services.** No monthly cost: free tiers and open source only. Ask the user before adding any service.

**Look.** Public commerce pages follow the design language above; shared pieces are in `src/components/commerce/` (`ui.ts` for class strings, `PageHero`, `Reveal`, `Field`, `SubmitCTA`). Event titles are written `Name · City` and are split into lines with `titleLines()` wherever they are set large; never print the dot in a headline. Motion pieces: `RollNumber` (rolling digits), `SpotsGrid` (one cell per spot), `Tilt` (pointer lean, mouse only), `StickyBuy` (phone buy bar), `Faq`. Admin charts are plain markup in `components/admin/Charts.tsx`; in the admin use `text-ink` on the accent and `pillOn` for filled pills so both themes read. Admin is in `src/components/admin/`: a fixed side rail on `md` and up, a top bar plus bottom tab bar on phones. Product photos go to the Supabase Storage bucket `ipheclan-products` (data URLs in dev), which is the one exception to "images → ImageKit".

## Greyform credit

The builder credit appears in three places and should stay: the footer link, `<meta name="designer">` via `metadata.other` in `layout.tsx`, and the DevTools console signature in `Credit.tsx`.

## Waiting lists

Out-of-stock shop items and sold-out tickets collect emails (`joinWaitlistAction`). `repo.listWaiting()` gives who is waiting per item; `/admin/shop` shows the count per item and the product page has `WaitingPanel`. "Email the N waiting" (`notifyWaitlistAction`) only works while the item is active with stock, sends one email each through Resend's batch endpoint (`sendRestockEmails`), and marks only the people actually reached (`waitlist.notified_at`), so nobody is told twice and a refused batch (free plan: 100 a day) can be finished the next day. Without `RESEND_API_KEY` + `EMAIL_FROM` the panel offers "Copy addresses" instead. A restock notice is the message they asked for, so it does not need the marketing tick; anything else does.

## Paystack

`PAYMENT_PROVIDER=paystack`, `PAYSTACK_SECRET_KEY` (a restricted key, `rk_test_`/`rk_live_`, with Transactions and Disputes & Refunds on Write; an older full `sk_` key also works) and `PAYSTACK_WEBHOOK_SECRET` (`whsec_`, from API configuration). All server only; the public key is not used, buyers pay on Paystack's own page. `payments/paystack.ts` implements the provider contract: initialize in kobo with `metadata.order_id`, refund by transaction reference. Webhooks are verified against the `Paystack-Signature` header (`t=<unix>,v1=<key id>:<hex>`, HMAC-SHA512 of `t.rawBody` keyed with the whole `whsec_` string, 300 s window, any `v1` may match); the deprecated `x-paystack-signature` is still accepted when the key is an `sk_`. A notice whose signature cannot be checked is not believed: only its reference is taken and Paystack's verify endpoint decides, so a forged notice changes nothing and a real one is never lost. The order page also calls `confirmOnReturn`, which asks Paystack's verify endpoint when a pending order is opened, so a late or unreachable webhook (always the case on localhost) never leaves a paid buyer waiting; it goes through the same `applyPaymentEvent`, so webhook and return cannot double-issue. A test key (`_test_`) on the Vercel production deployment closes checkout, because test payments are free. Webhook URL for the Paystack dashboard: `<site>/api/payments/webhook`. Refunds made inside the Paystack dashboard are not synced back; refund from the admin.

## When something breaks

- `lib/commerce/alerts.ts`: `reportError(where, err)` logs and, if `ALERT_WEBHOOK_URL` is set (a Discord or Slack incoming webhook), posts one short message per distinct failure per minute. Wired into every database call (`repo/sql.ts`), payment start, payment return check, the payment webhook (including any outcome that is not a clean sale), and both error screens via `POST /api/client-error`. `safe(where, promise, fallback)` is for optional data on a page: the page loads without it and the failure is reported.
- `SCHEMA_VERSION` in `repo/types.ts` must match `ipheclan.schema_version()` in `supabase/schema.sql`. Bump both when code starts needing something new from the database. Owners see a banner in the admin when the database is behind. This exists because `/admin/shop` crashed on 19 Dec 2026 when code that called `list_waiting` shipped before `schema.sql` was re-run.
- `app/admin/(panel)/error.tsx` keeps the admin menu on screen when one page fails.
- `PAYMENT_MERCHANT_NAME`: set when the Paystack account is not in Iphe Clan's name. Checkout then says whose name the buyer will see.
- Tee artwork lives in `public/merch/tee-*.webp` (from the designer's files, set on a light stage). Product `photos` may be site paths under `/merch/` as well as bucket URLs.

## Ticket counts are private

Client decision, 20 Dec 2026: the public never sees how many tickets exist or
how many are left. `SHOW_SPOTS` in `src/lib/commerce/display.ts` is the one
switch. While it is `false`:

- Event pages say "On sale now · Limited spots" or "Sold out". No number, no
  grid, no progress bar.
- `/api/availability` and the props sent to `TicketPanel` carry only "can I
  buy" (`publicLeft()` caps stock at the per-order limit). The real count must
  not reach the browser, so do not pass `stock` or `capacity` to a client
  component on a public page.
- `/live` (the stream overlay with the number) returns 404.
- Event summaries and descriptions are typed in the admin. Do not write a
  capacity into them.

The admin always shows the real numbers.

## Emails

`src/lib/commerce/email.ts`. Both emails share `shell()`.

- Tables and inline styles only. Anything in `<style>` is a bonus.
- The ticket QR is attached to the email (`cid:`), not loaded from the site,
  so it shows with pictures blocked and offline. Restock emails go through
  Resend's batch endpoint, which takes no attachments: keep them picture-free.
- The display font is loaded from `/fonts/anton.woff2` (CORS header in
  `next.config`). Apple Mail uses it; Gmail and Outlook fall back.
- "Add to calendar" in an email links to `/t/<code>/calendar`. Mail apps do
  not open `data:` links.
- `tests/commerce/order-email.test.ts` holds the rules. Keep HTML under 60 KB.

## Shop tab

There is no nav link to the shop. `components/commerce/ShopTab.tsx` is a tab
on the left edge, mounted in `SiteChrome` on every public page except the
shop, checkout, order and ticket pages. It reads `/api/shop-peek` and renders
nothing unless the shop switch is on and there is at least one product.

## Admin pointer feedback

Every link or button in the admin changes on hover. Row links use
`-mx-3 px-3 hover:bg-fg/[0.05]`; card links lift and brighten their border.
When adding one, give it a hover state in the same commit.

## Type: Anton is tall

Anton's capitals are 0.86 of the font size. Any display heading that can wrap
or has a `<br />` needs `leading-[0.9]` or more, or the lines touch. This was
missed once (20 Dec 2026) because the check ran in a fallback font: Google
Fonts was unreachable in the test environment. Check type with the real
fonts loaded, always.

## Admin feel

- `app/admin/(panel)/loading.tsx` is the skeleton shown while a page's data
  loads. It fades in after 140 ms so fast loads never flash it.
- `components/admin/NavProgress.tsx` is the hairline at the top. `AdminNav`
  lights the tapped tab before the page arrives.
- The admin keeps the system pointer on purpose: it is a tool full of text
  fields, selects and small targets, and it is used on phones at a door.
- Theme switch: `ThemeToggle` + `lib/theme-wipe.ts`. View Transitions API,
  with the new theme revealed through a tweened polygon from the button
  (tendrils for dark, rays for light). No support or reduced motion: instant.
- Admin home opens with a greeting and one sentence built from real numbers
  (`homeNudge`). Do not put invented claims in it.
- Events page, owners only: "Send me a sample" emails the ticket email with
  made-up order details to the signed-in admin. Nothing is saved.

## Layout rules that have bitten

- A 12-column grid's gaps alone need 11 x gap of width. `gap-24` (96px) only
  fits from `xl` up; at 1024 it pushed pages sideways. Use `md:gap-16 xl:gap-24`.
- `grid-cols-[1.1fr_0.9fr]` lets a long word widen its column. Write
  `minmax(0,1.1fr)`.
- A `truncate` span inside a flex row needs `min-w-0` too.
- Never export a constant from a `"use client"` file for a server component
  to read. The server gets a reference, not the value (`lib/admin-theme.ts`).
- Per-letter reveal wrappers (`inline-block overflow-hidden`) need
  `pr-[0.04em] -mr-[0.04em]`, or `tracking-tight` shaves the last letter.

## Ticket extras (21 Dec 2026)

- Ticket page: "WhatsApp it" is a `wa.me/?text=` link with no number, so the
  buyer picks "Message yourself". Never put the buyer's phone in that page:
  anyone holding the link can open it.
- `/t/<code>/wallpaper` is the ticket as a 1170x2532 lock screen, QR included.
  It is private like the ticket. `/t/<code>/card` is the public share card
  and must never carry the QR or the code.
- Door screen greets a good scan by first name; the instruction to the
  scanner ("Let them in") sits under it.
- Checkout shows Paystack's fee when `FEE_PAID_BY_BUYER` is true
  (`lib/commerce/display.ts`). It mirrors a switch in the Paystack dashboard.
- Event page in admin, after the start time: "Thank everyone who came" emails
  the people scanned in. The owner types the words; links are refused.
- `gmailDarkProof()` in `email.ts` is a TRIAL fix for the Gmail app in dark
  mode. Only "Sample B" from the admin uses it. Do not switch it on for
  buyers until someone has looked at Sample B in the real Gmail app.

## Guest tickets and several tickets per order (26 Dec 2026)

- **Several per order** was always supported; it is the "Most per order"
  number on the ticket in the admin. Every ticket in an order carries the
  buyer's name and its own code. The buyer forwards each ticket link.
- **Guest tickets** (giveaways, family): Admin → Events → the event → "Give
  free tickets". Owners only. `issueGuestTickets()` in `service.ts`.
  - It is an ordinary order for 0, created with the same `create_order` and
    `mark_order_paid` as a sale, so the stock check is the same atomic one
    and a giveaway cannot oversell the room. No schema change was needed.
  - The order number starts `GST-` (`isGuestOrderNumber`). That prefix is how
    lists, the email and the order pages know to say "Guest" and show no
    price. `payment_ref` is `guest:<who issued it>`.
  - Cancelling goes through `refundOrder`, which skips the payment company
    only when BOTH the prefix is `GST-` and the total is 0. Keep both
    conditions: either one alone could cancel a real sale without a refund.
  - Customer checkout still refuses any order that totals 0 (`quote()`), so
    nobody can get a free ticket from the public site.
- Tests: `tests/commerce/guest-tickets.test.ts`, on both backends.
