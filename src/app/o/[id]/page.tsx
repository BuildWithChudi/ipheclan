import { isGuestOrderNumber } from "@/lib/commerce/codes";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CalendarPlus, MapPin } from "lucide-react";
import MagneticCTA from "@/components/MagneticCTA";
import AutoRefresh from "@/components/commerce/AutoRefresh";
import CopyLink from "@/components/commerce/CopyLink";
import HoldTimer from "@/components/commerce/HoldTimer";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { formatTicketCode } from "@/lib/commerce/codes";
import { countryName, formatDateTime, formatEventDate, formatEventTime, formatMoney } from "@/lib/commerce/format";
import { resendEnv } from "@/lib/commerce/env";
import { getDeps, requestOrigin } from "@/lib/commerce/app";
import { confirmOnReturn } from "@/lib/commerce/service";
import { calendarHref, mapsUrl } from "@/lib/commerce/calendar";
import { titleLines } from "@/lib/commerce/title";
import { getRepo } from "@/lib/commerce/repo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your order",
  robots: { index: false, follow: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { reference?: string; trxref?: string };
}) {
  if (!UUID.test(params.id)) notFound();
  const repo = await getRepo();
  await repo.expireOrders();
  // Back from the payment page: ask the provider now rather than wait to be told.
  await confirmOnReturn(await getDeps(), params.id, {
    late: !!(searchParams?.reference || searchParams?.trxref),
  });
  const order = await repo.getOrder(params.id);
  if (!order) notFound();
  const event = order.eventId ? await repo.getEvent(order.eventId) : null;
  const paidEvent = order.status === "paid" && event ? event : null;
  const calendar = paidEvent ? calendarHref(paidEvent, `${requestOrigin()}/o/${order.id}`) : null;
  const maps = paidEvent ? mapsUrl(paidEvent) : null;
  const action =
    "inline-flex min-h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-fg/30 px-5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg";
  // The ticket itself, right here: nobody should have to click to find it.
  const qrs =
    order.status === "paid"
      ? await Promise.all(
          order.tickets.map((t) =>
            QRCode.toDataURL(`${requestOrigin()}/t/${t.code}`, {
              errorCorrectionLevel: "M",
              margin: 1,
              width: 440,
              color: { dark: "#0A0A0A", light: "#FAFAFA" },
            })
          )
        )
      : [];
  const first = order.customer.name.split(/\s+/)[0];

  // Only promise an email when one is actually going out.
  const emailOn = resendEnv() !== null;
  const copy = {
    pending: {
      heading: "One moment",
      body: "We're waiting for your payment to come through. This page updates by itself, so there's no need to refresh.",
    },
    paid: {
      heading: order.tickets.length ? "You're in." : "Order confirmed.",
      body: order.tickets.length
        ? `${first}, your ${order.tickets.length > 1 ? "tickets are" : "ticket is"} below.${emailOn ? ` We've emailed ${order.tickets.length > 1 ? "them" : "it"} to ${order.customer.email} too.` : " Save the link so you can find it again."}`
        : emailOn
          ? `${first}, thank you. A receipt is on its way to ${order.customer.email}.`
          : `${first}, thank you. Keep this page: it is your receipt.`,
    },
    expired: {
      heading: "Time ran out.",
      body: "The 15 minute hold ended before payment came through, so your spot was released. If you were charged, email contact@ipheclan.com with your order number and it will be honoured or refunded.",
    },
    refunded: {
      heading: "Refunded.",
      body: "This order was refunded. The money goes back to the way you paid; banks can take a few days to show it.",
    },
  }[order.status];

  return (
    <main className="min-h-screen bg-bg px-6 pb-24 pt-32 md:px-10 md:pb-32 md:pt-40">
      {order.status === "pending" ? <AutoRefresh /> : null}
      <div className="mx-auto max-w-7xl">
      <div>
        <p className={eyebrow}>Order number · {order.number}</p>
        <h1 className={`mt-8 ${displayHeading}`} style={{ fontSize: "clamp(3.5rem, 12vw, 9rem)" }}>
          {copy.heading}
        </h1>
        <p className="mt-8 max-w-xl font-sans text-lg leading-relaxed text-fg/70 sm:text-xl" role="status">
          {copy.body}
        </p>

        {order.status === "pending" ? (
          <div className="mt-8">
            <HoldTimer until={order.reservedUntil} serverNow={Date.now()} />
          </div>
        ) : null}

        <div className="mt-12 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-24">
        <div>
        {order.status === "paid" && order.tickets.length > 0 ? (
          <ul className="flex flex-col gap-5">
            {order.tickets.map((t, i) => (
              <li key={t.code} className="grid grid-cols-1 border border-fg/20 bg-surface sm:grid-cols-[auto_auto_1fr]">
                <div className="flex flex-col items-center justify-center gap-3 p-6 sm:p-7">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrs[i]}
                    alt="Your ticket's QR code. Show this at the door."
                    width={220}
                    height={220}
                    className="h-auto w-full max-w-[220px] bg-[#FAFAFA] p-2.5"
                  />
                </div>
                <div className="ticket-tear sm:hidden" aria-hidden />
                <div className="ticket-tear-v hidden sm:block" aria-hidden />
                <div className="flex flex-col justify-between gap-6 p-6 sm:p-7">
                  <div>
                    <p className={eyebrow}>
                      Admit one{order.tickets.length > 1 ? ` · ${i + 1} of ${order.tickets.length}` : ""}
                    </p>
                    <p className="mt-3 font-display text-4xl uppercase leading-[0.9] tracking-tight text-fg sm:text-5xl">
                      {titleLines(event?.title ?? "Ticket").map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))}
                    </p>
                    {event?.startsAt ? (
                      <p className="mt-4 font-sans text-base leading-snug text-fg/80">
                        {formatEventDate(event.startsAt, event.timezone)}, {formatEventTime(event.startsAt, event.timezone)}
                        {event.venue ? (
                          <>
                            <br />
                            {[event.venue, event.address, event.city].filter(Boolean).join(", ")}
                          </>
                        ) : null}
                      </p>
                    ) : null}
                    <p className="mt-4 font-mono text-xs uppercase tracking-widest text-muted">
                      Ticket code <span className="ml-2 text-fg">{formatTicketCode(t.code)}</span>
                    </p>
                  </div>
                  <div>
                    <a
                      href={`/t/${t.code}`}
                      data-cursor="hover"
                      className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-accent px-8 font-mono text-xs uppercase tracking-widest text-ink transition-colors hover:bg-accent/90 sm:w-auto"
                    >
                      Open full ticket
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

          {order.status === "paid" ? (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              <CopyLink className={`${action} col-span-2 border-fg bg-fg !text-bg`} label="Copy link to this page" />
              {calendar ? (
                <a href={calendar} download={`${event!.slug}.ics`} data-cursor="hover" className={action}>
                  <CalendarPlus size={15} strokeWidth={1.5} />
                  <span className="sm:hidden">Calendar</span>
                  <span className="hidden sm:inline">Add to calendar</span>
                </a>
              ) : null}
              {maps ? (
                <a href={maps} target="_blank" rel="noopener noreferrer" data-cursor="hover" className={action}>
                  <MapPin size={15} strokeWidth={1.5} />
                  Directions
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
        <aside>
          <p className={eyebrow}>Receipt{order.paidAt ? ` · Paid ${formatDateTime(order.paidAt, event?.timezone ?? "Africa/Lagos")}` : ""}</p>
        <dl className="mt-5 flex flex-col gap-3 border-t border-line pt-6 font-sans text-sm">
          {order.items.map((i) => (
            <div key={i.id} className="flex justify-between gap-4">
              <dt className="text-fg">
                {i.quantity} × {i.name}
                {i.variantName ? ` (${i.variantName})` : ""}
                {i.kind === "merch" && order.eventId ? <span className="text-muted"> · collect at the event</span> : null}
              </dt>
              <dd className="text-fg tabular-nums">
                {order.totalMinor === 0 && isGuestOrderNumber(order.number) ? "" : formatMoney(i.unitPriceMinor * i.quantity, order.currency)}
              </dd>
            </div>
          ))}
          {order.deliveryMinor > 0 ? (
            <div className="flex justify-between gap-4 text-muted">
              <dt>Delivery</dt>
              <dd className="tabular-nums">{formatMoney(order.deliveryMinor, order.currency)}</dd>
            </div>
          ) : null}
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-line pt-4">
            <dt className="font-mono text-xs uppercase tracking-widest text-muted">
              {order.status === "paid" ? "Paid" : "Total"}
            </dt>
            <dd className="font-display text-3xl leading-none tracking-tight text-fg tabular-nums">
              {order.totalMinor === 0 && isGuestOrderNumber(order.number) ? "Guest" : formatMoney(order.totalMinor, order.currency)}
            </dd>
          </div>
        </dl>

        {order.shipping ? (
          <p className="mt-8 font-sans text-sm leading-relaxed text-muted">
            Delivering to: {order.shipping.address}, {order.shipping.city}
            {order.shipping.postcode ? `, ${order.shipping.postcode}` : ""}, {countryName(order.shipping.country)}
          </p>
        ) : null}

        {order.status === "expired" || order.status === "refunded" ? (
          <div className="mt-12">
            <MagneticCTA variant="ghost" href={event ? `/events/${event.slug}` : "/events"}>
              {order.status === "expired" ? "Try again" : "Back to events"}
            </MagneticCTA>
          </div>
        ) : null}

        <p className="mt-16 font-sans text-sm text-muted">
          Something wrong? Email{" "}
          <a href="mailto:contact@ipheclan.com" data-cursor="hover" className="text-fg underline underline-offset-4 transition-colors hover:text-accent">
            contact@ipheclan.com
          </a>{" "}
          and quote {order.number}.
        </p>
        </aside>
        </div>
      </div>
      </div>
    </main>
  );
}
