import { SHOW_SPOTS } from "@/lib/commerce/display";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import MagneticCTA from "@/components/MagneticCTA";
import PageHero from "@/components/commerce/PageHero";
import Reveal from "@/components/commerce/Reveal";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { HERO_CLIPS } from "@/lib/cloudinary";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { eventAvailability } from "@/lib/commerce/service";
import { titleLines } from "@/lib/commerce/title";

export const dynamic = "force-dynamic";

const title = "Events";
const description =
  "Meet Iphe in person. Meet and greets with the Iphe Clan. Limited spots.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/events" },
  openGraph: { title: `${title} | Iphe`, description, url: "/events", type: "website" },
  twitter: { title: `${title} | Iphe`, description },
};

export default async function EventsPage() {
  const repo = await getRepo();
  const events = await repo.listEvents({ publishedOnly: true });
  const now = Date.now();
  const upcoming = events.filter((e) => e.startsAt && new Date(e.startsAt).getTime() > now);
  const past = events
    .filter((e) => e.startsAt && new Date(e.startsAt).getTime() <= now)
    .reverse();
  const live = await Promise.all(upcoming.map((e) => eventAvailability(repo, e.id)));
  const sold = upcoming.length > 0 ? (await repo.getStats()).events : [];
  const dayParts = (iso: string, timeZone: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", weekday: "short", timeZone }).formatToParts(new Date(iso));
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return { day: get("day"), month: get("month"), weekday: get("weekday") };
  };

  return (
    <main className="bg-bg">
      <PageHero
        eyebrow="Iphe Clan · Events"
        title={["In Person"]}
        lines={["Off the feed and into the room.", "Small rooms. Limited spots."]}
        clips={HERO_CLIPS.events}
        short={upcoming.length > 0}
      >
        {upcoming.length === 0 ? (
          <MagneticCTA variant="primary" href="/clan">
            Join the Clan
          </MagneticCTA>
        ) : null}
      </PageHero>

      <section className="px-6 pb-24 pt-16 md:px-10 md:pb-28 md:pt-24">
        <div className="mx-auto max-w-7xl">
          {upcoming.length === 0 ? (
            <Reveal className="grid grid-cols-1 gap-8 border-t border-line pt-12 lg:grid-cols-2 lg:gap-24">
              <h2 className={displayHeading} style={{ fontSize: "clamp(2.5rem, 6vw, 5rem)" }}>
                Nothing announced yet.
              </h2>
              <p className="max-w-md font-sans text-lg leading-relaxed text-fg/65 sm:text-xl lg:pt-3">
                Join the Clan on the platform you actually open and you&apos;ll
                hear when the next one is announced.
              </p>
            </Reveal>
          ) : (
            <>
              <Reveal>
                <p className={eyebrow}>On sale now</p>
              </Reveal>
              <ul className="mt-8 border-t border-line">
                {upcoming.map((event, i) => {
                  const left = live[i].spotsLeft;
                  const capacity = (sold.find((x) => x.eventId === event.id)?.sold ?? 0) + left;
                  const pct = capacity > 0 ? Math.round(((capacity - left) / capacity) * 100) : 0;
                  const d = dayParts(event.startsAt!, event.timezone);
                  const ticket = live[i].tickets[0];
                  return (
                    <li key={event.id} className="border-b border-line">
                      <Reveal delay={i * 0.08}>
                        <Link
                          href={`/events/${event.slug}`}
                          data-cursor="hover"
                          className="group grid grid-cols-[auto_1fr] items-start gap-x-6 gap-y-8 py-10 sm:gap-x-10 md:py-14 lg:grid-cols-[auto_1fr_minmax(15rem,18rem)] lg:items-center lg:gap-x-14"
                        >
                          <div className="flex w-[4.5rem] flex-col items-center border border-fg/25 py-3 transition-colors duration-500 group-hover:border-accent group-hover:bg-accent group-hover:text-ink sm:w-24 sm:py-4">
                            <span className="font-mono text-xs uppercase tracking-widest opacity-70">{d.weekday}</span>
                            <span className="mt-1 font-display text-5xl leading-none tracking-tight sm:text-6xl">{d.day}</span>
                            <span className="mt-1 font-mono text-xs uppercase tracking-widest">{d.month}</span>
                          </div>

                          <div className="min-w-0">
                            <p className={eyebrow}>
                              {[event.venue, event.city].filter(Boolean).join(" · ")}
                              <span className="block sm:inline">
                                <span className="hidden sm:inline"> · </span>
                                {formatEventTime(event.startsAt!, event.timezone)}
                              </span>
                            </p>
                            <h2
                              className={`mt-4 ${displayHeading} transition-transform duration-700 ease-out group-hover:translate-x-2`}
                              style={{ fontSize: "clamp(2.25rem, 6.5vw, 5.5rem)" }}
                            >
                              {titleLines(event.title).map((line) => (
                                <span key={line} className="block">
                                  {line}
                                </span>
                              ))}
                            </h2>
                          </div>

                          <div className="col-span-2 lg:col-span-1">
                            <div className="flex items-baseline justify-between gap-4 font-mono text-xs uppercase tracking-widest">
                              <span className="text-fg">
                                {left <= 0
                                  ? "Sold out · Waitlist open"
                                  : SHOW_SPOTS
                                    ? `${left} of ${capacity} spots left`
                                    : "Limited spots"}
                              </span>
                              {ticket ? <span className="text-fg">{formatMoney(ticket.priceMinor, ticket.currency)}</span> : null}
                            </div>
                            {SHOW_SPOTS ? (
                            <div
                              className="mt-3 h-1 w-full bg-fg/15"
                              role="img"
                              aria-label={`${100 - pct}% of spots left`}
                            >
                              <div className="h-full bg-accent transition-[width] duration-1000" style={{ width: `${100 - pct}%` }} />
                            </div>
                            ) : (
                              <div className="mt-3 h-px w-full bg-fg/15" />
                            )}
                            <span className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 font-mono text-xs uppercase tracking-widest text-ink transition-colors group-hover:bg-accent/90 sm:w-auto">
                              {left > 0 ? "Get ticket" : "Join the waitlist"}
                              <ArrowUpRight
                                size={16}
                                strokeWidth={2}
                                className="transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                              />
                            </span>
                          </div>
                        </Link>
                      </Reveal>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {past.length > 0 ? (
            <div className="mt-24 md:mt-32">
              <p className={eyebrow}>Archive</p>
              <ul className="mt-6 border-t border-line">
                {past.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-col gap-1 border-b border-line py-5 text-muted sm:flex-row sm:items-baseline sm:justify-between"
                  >
                    <span className="font-display text-2xl uppercase tracking-tight">{event.title.replace(/\s+·\s+/g, ", ")}</span>
                    <span className="font-mono text-xs uppercase tracking-widest">
                      {formatEventDate(event.startsAt!, event.timezone)}
                      {event.city ? ` · ${event.city}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
