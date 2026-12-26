"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import MagneticCTA from "@/components/MagneticCTA";
import { formatMoney } from "@/lib/commerce/format";
import { CurrencyPicker, Money } from "./Currency";
import RollNumber from "./RollNumber";
import SpotsGrid from "./SpotsGrid";
import Stepper from "./Stepper";
import Tilt from "./Tilt";
import WaitlistForm from "./WaitlistForm";
import { EASE, eyebrow } from "./ui";

export type PanelTicket = {
  id: string;
  name: string;
  priceMinor: number;
  currency: string;
  left: number;
  maxPerOrder: number;
};

const POLL_MS = 10_000;

/**
 * The live part of an event page: how many spots are left, and either the buy
 * controls or, once sold out, the waitlist form. The count comes down in the
 * server HTML and is then refreshed every ten seconds while the tab is visible.
 */
export default function TicketPanel({
  eventSlug,
  initial,
  checkoutOpen,
  label,
  capacity,
  showCount,
  eventLine,
}: {
  eventSlug: string;
  initial: PanelTicket[];
  checkoutOpen: boolean;
  label: string;
  /** Spots in the room in total, for the grid. 0 when counts are hidden. */
  capacity: number;
  /** False: say "on sale" or "sold out" and never a number. */
  showCount: boolean;
  /** "Sun 27 Dec · Lagos", printed on the ticket stub. */
  eventLine: string;
}) {
  const [tickets, setTickets] = useState(initial);
  const [selected, setSelected] = useState(initial[0]?.id ?? "");
  const [qty, setQty] = useState(1);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/availability?event=${encodeURIComponent(eventSlug)}`, {
          cache: "no-store",
        });
        if (!res.ok || stop) return;
        const data = (await res.json()) as { tickets: { id: string; left: number }[] };
        setTickets((prev) =>
          prev.map((t) => ({ ...t, left: data.tickets.find((x) => x.id === t.id)?.left ?? 0 }))
        );
      } catch {
        // offline for a moment: keep the last number
      }
    };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [eventSlug]);

  const spotsLeft = tickets.reduce((n, t) => n + t.left, 0);
  const ticket = tickets.find((t) => t.id === selected && t.left > 0) ?? tickets.find((t) => t.left > 0);
  const soldOut = spotsLeft <= 0;
  const max = ticket ? Math.min(ticket.maxPerOrder, ticket.left) : 1;
  const quantity = Math.min(qty, max);
  const waitlistProduct = tickets[0]?.id;

  const total = Math.max(capacity, spotsLeft);
  const perks = [
    max > 1 ? `Up to ${ticket?.maxPerOrder ?? 1} tickets each` : "One ticket per order",
    "Your QR ticket shows the moment you pay",
    "Your spot is held for 15 minutes once you press Pay",
  ];

  return (
    <section id="tickets" className="relative w-full scroll-mt-20 border-t border-line bg-bg px-6 py-20 md:px-10 md:py-28">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16 xl:gap-24">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8, ease: EASE }}
        >
          <div className="flex items-center gap-5">
            <p className={eyebrow}>{label}</p>
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-fg">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              {showCount ? "Live count" : soldOut ? "Sold out" : "On sale now"}
            </span>
          </div>

          {showCount ? (
            <>
          <p className="mt-6 flex items-end gap-4 sm:gap-6" aria-live="polite" aria-atomic>
            <span className="sr-only">
              {spotsLeft} of {total} spots left
            </span>
            <span
              className="font-display leading-[0.8] tracking-tight text-fg"
              style={{ fontSize: "clamp(8rem, 30vw, 21rem)" }}
            >
              <RollNumber value={spotsLeft} />
            </span>
            <span aria-hidden className="pb-[0.6em] font-mono text-xs uppercase leading-relaxed tracking-widest text-muted sm:text-sm">
              of {total}
              <br />
              {soldOut ? "sold out" : spotsLeft === 1 ? "spot left" : "spots left"}
            </span>
          </p>

          <div className="mt-10 sm:mt-12">
            <SpotsGrid total={total} left={spotsLeft} />
            <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-xs uppercase tracking-widest text-muted" aria-hidden>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 border border-fg/35" /> Open
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 bg-fg/25" /> Taken
              </span>
              {!soldOut ? (
                <span className="inline-flex items-center gap-2 text-fg">
                  <span className="h-2.5 w-2.5 bg-accent" /> Next one
                </span>
              ) : null}
            </p>
          </div>
            </>
          ) : (
            <div aria-live="polite" aria-atomic>
              <p
                className="mt-6 font-display text-[clamp(4.5rem,17vw,12rem)] uppercase leading-[0.92] tracking-tight text-fg lg:text-[clamp(4.5rem,12vw,12rem)]"
              >
                {soldOut ? (
                  <>
                    All
                    <br />
                    gone.
                  </>
                ) : (
                  <>
                    Limited
                    <br />
                    spots.
                  </>
                )}
              </p>
              <p className="mt-8 max-w-md font-sans text-base leading-relaxed text-muted sm:text-lg">
                {soldOut
                  ? "Every spot for this one is taken. Join the waitlist and you hear first if one opens."
                  : ticket && ticket.maxPerOrder > 1
                    ? `One small room. Up to ${ticket.maxPerOrder} tickets each. When they are gone, that is it for this one.`
                    : "One small room, one ticket each. When they are gone, that is it for this one."}
              </p>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ delay: 0.1, duration: 0.8, ease: EASE }}
          className="flex flex-col lg:pt-12"
        >
          {!soldOut && ticket && checkoutOpen ? (
            <Tilt className="w-full lg:max-w-lg lg:self-end">
              <div className="ticket-stub border border-fg/20 bg-surface">
                <div className="flex flex-col gap-1.5 px-6 pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-9 sm:pt-8 lg:flex-col lg:items-start lg:gap-1.5 xl:flex-row xl:items-center xl:gap-4">
                  <span className="whitespace-nowrap font-mono text-xs uppercase tracking-widest text-muted">Iphe Clan · Admit one</span>
                  <span className="whitespace-nowrap font-mono text-xs uppercase tracking-widest text-fg">{eventLine}</span>
                </div>

                <div className="px-6 pb-8 pt-8 sm:px-9 sm:pb-10 sm:pt-10">
                  {tickets.length > 1 ? (
                    <div className="mb-8 flex flex-col border-t border-line" role="radiogroup" aria-label="Ticket type">
                      {tickets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          role="radio"
                          aria-checked={t.id === ticket.id}
                          disabled={t.left <= 0}
                          onClick={() => setSelected(t.id)}
                          data-cursor="hover"
                          className="flex min-h-14 items-center justify-between gap-4 border-b border-line py-4 text-left disabled:opacity-40"
                        >
                          <span className="flex items-center gap-3 font-sans text-base text-fg">
                            <span
                              className={`h-3 w-3 rounded-full border border-fg transition-colors ${
                                t.id === ticket.id ? "bg-fg" : ""
                              }`}
                            />
                            {t.name}
                          </span>
                          <span className="font-mono text-xs uppercase tracking-widest text-muted">
                            {t.left <= 0 ? "Sold out" : formatMoney(t.priceMinor, t.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <p className={eyebrow}>{ticket.name}</p>
                  <p
                    className="mt-3 font-display leading-none tracking-tight text-fg tabular-nums"
                    style={{ fontSize: "clamp(3.5rem, 9vw, 6rem)" }}
                  >
                    <Money amountMinor={ticket.priceMinor * quantity} currency={ticket.currency} stack display />
                  </p>
                  <CurrencyPicker className="mt-5" />

                  {max > 1 ? (
                    <div className="mt-7 flex items-center gap-5">
                      <Stepper value={quantity} max={max} onChange={setQty} label="Tickets" />
                      <span className="font-mono text-xs uppercase tracking-widest text-muted">
                        Up to {ticket.maxPerOrder} each
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="ticket-tear" aria-hidden />

                <div className="px-6 pb-7 pt-7 sm:px-9 sm:pb-9 sm:pt-8">
                  <MagneticCTA
                    variant="primary"
                    href={`/checkout?event=${encodeURIComponent(eventSlug)}&ticket=${ticket.id}&qty=${quantity}`}
                  >
                    {quantity > 1 ? `Get ${quantity} tickets` : "Get your ticket"}
                  </MagneticCTA>
                  <ul className="mt-7 flex flex-col gap-2.5">
                    {perks.map((perk) => (
                      <li key={perk} className="flex items-center gap-3 font-sans text-sm text-fg/65">
                        <span aria-hidden className="h-1 w-1 shrink-0 bg-fg/50" />
                        {perk}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Tilt>
          ) : (
            <div className="flex flex-col gap-8">
              <div>
                <h2
                  className="font-display uppercase leading-[0.9] tracking-tight text-fg"
                  style={{ fontSize: "clamp(2.5rem, 6vw, 4.5rem)" }}
                >
                  {soldOut ? "Sold out." : "Opening soon."}
                </h2>
                <p className="mt-5 max-w-md font-sans text-base leading-relaxed text-fg/65 sm:text-lg">
                  {soldOut
                    ? "Every spot is taken or being paid for right now. If someone doesn't finish, theirs comes back here. Leave your details and we'll message you if one does."
                    : "Tickets are not on sale yet. Leave your details and you'll hear the moment they are."}
                </p>
              </div>
              {waitlistProduct ? (
                <WaitlistForm
                  productId={waitlistProduct}
                  cta={soldOut ? "Join the waitlist" : "Tell me first"}
                />
              ) : null}
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
