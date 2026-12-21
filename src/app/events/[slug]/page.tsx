import { SHOW_SPOTS, publicLeft } from "@/lib/commerce/display";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MagneticCTA from "@/components/MagneticCTA";
import { CalendarPlus, MapPin } from "lucide-react";
import { CurrencyProvider } from "@/components/commerce/Currency";
import Countdown from "@/components/commerce/Countdown";
import Faq, { type FaqItem } from "@/components/commerce/Faq";
import PageHero from "@/components/commerce/PageHero";
import PreviewBanner from "@/components/commerce/PreviewBanner";
import Reveal from "@/components/commerce/Reveal";
import StickyBuy from "@/components/commerce/StickyBuy";
import TicketPanel from "@/components/commerce/TicketPanel";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { HERO_CLIPS } from "@/lib/cloudinary";
import { checkoutOpen } from "@/lib/commerce/app";
import { getAdmin } from "@/lib/commerce/auth";
import { calendarHref, mapsUrl } from "@/lib/commerce/calendar";
import { getCurrencyState } from "@/lib/commerce/currency";
import { siteUrl } from "@/lib/commerce/env";
import { countryName, formatEventDate, formatEventTime, formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { eventAvailability } from "@/lib/commerce/service";
import { titleLines } from "@/lib/commerce/title";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const repo = await getRepo();
  const event = await repo.getEventBySlug(params.slug);
  if (!event || event.status !== "published") {
    return { title: "Event", robots: { index: false, follow: false } };
  }
  const when = event.startsAt ? formatEventDate(event.startsAt, event.timezone) : "";
  const description =
    event.summary || [event.title, when, event.city].filter(Boolean).join(" · ");
  return {
    title: event.title,
    description,
    alternates: { canonical: `/events/${event.slug}` },
    openGraph: { title: `${event.title} | Iphe`, description, url: `/events/${event.slug}`, type: "website" },
    twitter: { title: `${event.title} | Iphe`, description },
  };
}

export default async function EventPage({ params }: Props) {
  const repo = await getRepo();
  const event = await repo.getEventBySlug(params.slug);
  const isPreview = event?.status !== "published";
  if (!event || (isPreview && !getAdmin())) notFound();

  const { tickets, addOns, spotsLeft } = await eventAvailability(repo, event.id);
  // Spots in the room = sold + still open. Counted once per page view.
  const sold = (await repo.getStats()).events.find((e) => e.eventId === event.id)?.sold ?? 0;
  const capacity = sold + spotsLeft;
  const serverNow = Date.now();
  const money = await getCurrencyState();
  const startsAt = event.startsAt ? new Date(event.startsAt).getTime() : null;
  const isPast = startsAt !== null && startsAt <= serverNow;
  const onSale = !isPast && !isPreview && tickets.length > 0 && startsAt !== null;
  const open = checkoutOpen();

  const dateLine = event.startsAt
    ? `${formatEventDate(event.startsAt, event.timezone)} · ${formatEventTime(event.startsAt, event.timezone)}`
    : "Date to be announced";
  const placeLine = [event.venue, event.city].filter(Boolean).join(" · ");

  const facts: [string, string][] = [];
  if (event.startsAt) {
    facts.push(["Date", formatEventDate(event.startsAt, event.timezone)]);
    facts.push(["Time", formatEventTime(event.startsAt, event.timezone)]);
  }
  if (event.venue) facts.push(["Venue", [event.venue, event.address, event.city].filter(Boolean).join(", ")]);
  const paragraphs = event.description.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const jsonLd =
    !isPreview && event.startsAt
      ? {
          "@context": "https://schema.org",
          "@type": "Event",
          name: event.title,
          description: event.summary || undefined,
          startDate: event.startsAt,
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          eventStatus: "https://schema.org/EventScheduled",
          location: {
            "@type": "Place",
            name: event.venue ?? event.city ?? "",
            address: [event.address, event.city, event.country].filter(Boolean).join(", "),
          },
          organizer: { "@type": "Person", name: "Iphe Afolabi", url: siteUrl() },
          offers: tickets[0]
            ? {
                "@type": "Offer",
                url: `${siteUrl()}/events/${event.slug}`,
                price: (tickets[0].priceMinor / 100).toFixed(2),
                priceCurrency: tickets[0].currency,
                availability:
                  spotsLeft > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
              }
            : undefined,
        }
      : null;

  const shortDate = event.startsAt
    ? new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: event.timezone }).format(new Date(event.startsAt))
    : "";
  const eventLine = [shortDate, event.city].filter(Boolean).join(" · ");
  const price = tickets[0] ? formatMoney(tickets[0].priceMinor, tickets[0].currency) : "";
  const canBuy = onSale && spotsLeft > 0 && open;
  const calendar = calendarHref(event, `${siteUrl()}/events/${event.slug}`);
  const maps = mapsUrl(event);
  const perOrder = tickets[0]?.maxPerOrder ?? 1;

  const faq: FaqItem[] = [
    {
      q: "How do I get in?",
      a: "Your ticket is a QR code. It shows on screen the moment you pay, with a link you can keep. Open it at the door, turn your brightness up, and it is scanned once.",
    },
    {
      q: "Can I buy for a friend?",
      a:
        perOrder > 1
          ? `You can buy up to ${perOrder} tickets in one go. Each one is its own QR code, so send your friend theirs.`
          : "One ticket per order, in the name of whoever is coming. Send your friend this page so they can get their own.",
    },
    {
      q: "What if it sells out while I am paying?",
      a: "It cannot. Your spot is held for 15 minutes from the moment you start checkout. If you don't finish in time, it goes back on sale for the next person.",
    },
    {
      q: "Can I get a refund?",
      a: "No. Tickets are not refunded, except where the law says they must be.",
    },
    ...(addOns.length > 0
      ? [{ q: "How do I get my merch?", a: "Add it at checkout and collect it at the event. Nothing is posted." }]
      : []),
  ];

  const linkClass =
    "inline-flex min-h-12 items-center gap-2.5 rounded-full border border-fg/30 px-5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg";

  return (
    <CurrencyProvider initial={money}>
    <main className="bg-bg">
      {jsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      ) : null}

      <PageHero
        eyebrow="Iphe Clan · In person"
        title={titleLines(event.title)}
        lines={[dateLine, placeLine].filter(Boolean)}
        clips={HERO_CLIPS.events}
        cue={onSale ? "Scroll" : undefined}
      >
        {onSale ? (
          <>
            <MagneticCTA variant="primary" href="#tickets">
              {canBuy ? `Get your ticket · ${price}` : "Join the waitlist"}
            </MagneticCTA>
            <span className="inline-flex items-center gap-2.5 font-mono text-xs uppercase tracking-widest text-fg/80">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              {spotsLeft <= 0
                ? "Sold out · Waitlist open"
                : SHOW_SPOTS
                  ? `${spotsLeft} of ${capacity} spots left`
                  : "On sale now · Limited spots"}
            </span>
          </>
        ) : null}
      </PageHero>

      <section className="relative w-full bg-bg px-6 py-20 md:px-10 md:py-28">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-24">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <p className={eyebrow}>{eventLine}</p>
            <h2 className={`mt-6 ${displayHeading}`} style={{ fontSize: "clamp(3rem, 8vw, 7rem)" }}>
              The Details
            </h2>
            {event.summary ? (
              <p className="mt-8 max-w-lg text-balance font-sans text-xl font-medium leading-snug text-fg sm:text-2xl">
                {event.summary}
              </p>
            ) : null}
            {paragraphs.length > 0 ? (
              <div className="mt-6 max-w-lg space-y-5 font-sans text-base leading-relaxed text-fg/65 sm:text-lg">
                {paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            ) : null}
            {!isPast && (calendar || maps) ? (
              <div className="mt-10 flex flex-wrap gap-3">
                {calendar ? (
                  <a href={calendar} download={`${event.slug}.ics`} data-cursor="hover" className={linkClass}>
                    <CalendarPlus size={15} strokeWidth={1.5} />
                    Add to calendar
                  </a>
                ) : null}
                {maps ? (
                  <a href={maps} target="_blank" rel="noopener noreferrer" data-cursor="hover" className={linkClass}>
                    <MapPin size={15} strokeWidth={1.5} />
                    Open in Maps
                  </a>
                ) : null}
              </div>
            ) : null}
          </Reveal>

          <Reveal delay={0.1} className="lg:pt-12">
            {!isPast && event.startsAt ? (
              <div className="mb-10">
                <p className={`${eyebrow} mb-5`}>Starts in</p>
                <Countdown target={event.startsAt} serverNow={serverNow} compact />
              </div>
            ) : null}
            <dl className="border-t border-line">
              {facts.map(([term, value]) => (
                <div
                  key={term}
                  className="flex items-baseline justify-between gap-6 border-b border-line py-5 sm:py-6"
                >
                  <dt className="font-mono text-xs uppercase tracking-widest text-muted">{term}</dt>
                  <dd className="max-w-[20rem] text-balance text-right font-sans text-base font-medium text-fg sm:text-lg">{value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      {isPast ? (
        <section className="w-full bg-bg px-6 pb-24 md:px-10 md:pb-40">
          <div className="mx-auto max-w-7xl border-t border-line pt-12">
            <h2 className={displayHeading} style={{ fontSize: "clamp(2.5rem, 7vw, 6rem)" }}>
              That&apos;s a wrap.
            </h2>
            <p className="mt-5 max-w-md font-sans text-base text-fg/65 sm:text-lg">
              This one has happened. Join the Clan to hear what&apos;s next.
            </p>
            <div className="mt-10">
              <MagneticCTA variant="ghost" href="/clan">
                Join the Clan
              </MagneticCTA>
            </div>
          </div>
        </section>
      ) : null}

      {onSale ? (
        <TicketPanel
          eventSlug={event.slug}
          checkoutOpen={open}
          label="Tickets"
          capacity={SHOW_SPOTS ? capacity : 0}
          showCount={SHOW_SPOTS}
          eventLine={eventLine}
          initial={tickets.map((t) => ({
            id: t.id,
            name: t.name,
            priceMinor: t.priceMinor,
            currency: t.currency,
            left: publicLeft(t.stock, t.maxPerOrder),
            maxPerOrder: t.maxPerOrder,
          }))}
        />
      ) : null}

      {onSale && spotsLeft > 0 && addOns.length > 0 ? (
        <section className="relative w-full bg-bg px-6 pb-24 md:px-10 md:pb-40">
          <div className="mx-auto max-w-7xl">
            <Reveal>
              <h2 className={displayHeading} style={{ fontSize: "clamp(2.5rem, 6vw, 5rem)" }}>
                Collect at the door
              </h2>
              <p className="mt-5 max-w-md font-sans text-base text-fg/65 sm:text-lg">
                Add it at checkout and collect it at the event. Nothing is posted.
              </p>
            </Reveal>
            <ul className="mt-12 border-t border-line">
              {addOns.map((p) => (
                <li
                  key={p.id}
                  className="flex items-baseline justify-between gap-6 border-b border-line py-5"
                >
                  <span className="font-display text-2xl uppercase tracking-tight text-fg sm:text-3xl">
                    {p.name}
                  </span>
                  <span className="font-mono text-xs uppercase tracking-widest text-muted">
                    {formatMoney(p.priceMinor, p.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {onSale ? (
        <section className="relative w-full bg-bg px-6 pb-24 md:px-10 md:pb-32">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-24">
            <Reveal>
              <h2 className={`${displayHeading} text-balance`} style={{ fontSize: "clamp(2.5rem, 6vw, 5rem)" }}>
                Before you buy
              </h2>
              <p className="mt-6 max-w-xs font-sans text-base text-fg/65">
                Still unsure? Email{" "}
                <a href="mailto:contact@ipheclan.com" data-cursor="hover" className="text-fg underline underline-offset-4 transition-colors hover:text-accent">
                  contact@ipheclan.com
                </a>{" "}
                before you buy.
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <Faq items={faq} />
            </Reveal>
          </div>
        </section>
      ) : null}

      {onSale && !isPreview ? (
        <StickyBuy
          price={canBuy ? price : "Sold out"}
          note={canBuy ? (SHOW_SPOTS ? `${spotsLeft} of ${capacity} spots left` : "Limited spots") : "Waitlist open"}
          cta={canBuy ? "Get ticket" : "Waitlist"}
        />
      ) : null}

      {isPreview ? (
        <PreviewBanner>Draft · Only you can see this page · Not on sale</PreviewBanner>
      ) : null}
    </main>
    </CurrencyProvider>
  );
}
