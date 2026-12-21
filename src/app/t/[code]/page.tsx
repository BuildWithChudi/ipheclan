import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CalendarPlus, MapPin, MessageCircle } from "lucide-react";
import CopyLink from "@/components/commerce/CopyLink";
import Reveal from "@/components/commerce/Reveal";
import ShareCard from "@/components/commerce/ShareCard";
import { SaveWallpaper } from "@/components/commerce/TicketKeep";
import Tilt from "@/components/commerce/Tilt";
import { eyebrow } from "@/components/commerce/ui";
import { requestOrigin } from "@/lib/commerce/app";
import { calendarHref, mapsUrl } from "@/lib/commerce/calendar";
import { formatTicketCode, normalizeTicketCode } from "@/lib/commerce/codes";
import { formatDateTime, formatEventDate, formatEventTime } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { titleLines } from "@/lib/commerce/title";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your ticket",
  robots: { index: false, follow: false },
};

export default async function TicketPage({ params }: { params: { code: string } }) {
  const code = normalizeTicketCode(params.code);
  if (!code) notFound();
  const repo = await getRepo();
  const ticket = await repo.getTicket(code);
  if (!ticket) notFound();

  const { event } = ticket;
  const valid = ticket.status === "valid";
  const qr = valid
    ? await QRCode.toDataURL(`${requestOrigin()}/t/${ticket.code}`, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 560,
        color: { dark: "#0A0A0A", light: "#FAFAFA" },
      })
    : null;

  const rows: [string, string][] = [["Name", ticket.holderName]];
  if (event.startsAt) {
    rows.push(["Date", formatEventDate(event.startsAt, event.timezone)]);
    rows.push(["Time", formatEventTime(event.startsAt, event.timezone)]);
  }
  if (event.venue) rows.push(["Venue", [event.venue, event.address].filter(Boolean).join(", ")]);
  if (event.city) rows.push(["City", event.city]);
  if (ticket.addOns) rows.push(["To collect", ticket.addOns]);

  const calendar = valid ? calendarHref(event, `${requestOrigin()}/t/${ticket.code}`) : null;
  const maps = valid ? mapsUrl(event) : null;
  // No phone number in the link: WhatsApp opens its chat picker and the buyer
  // chooses "Message yourself". The buyer's number is never put in this page.
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    [
      `My ticket: ${event.title}`,
      event.startsAt ? `${formatEventDate(event.startsAt, event.timezone)}, ${formatEventTime(event.startsAt, event.timezone)}` : "",
      event.venue ? [event.venue, event.address].filter(Boolean).join(", ") : "",
      `${requestOrigin()}/t/${ticket.code}`,
    ]
      .filter(Boolean)
      .join("\n")
  )}`;
  const action =
    "inline-flex min-h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-fg/30 px-4 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg";

  return (
    <main className="min-h-screen bg-bg px-6 pb-24 pt-28 md:px-10 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-7xl">
      <div>
        <Reveal immediate y={12}>
          <div className="flex items-center justify-between gap-4">
            <p className={eyebrow}>Your ticket · Order {ticket.orderNumber}</p>
            <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-fg">
              <span className={`h-1.5 w-1.5 rounded-full ${valid ? (ticket.checkedInAt ? "bg-fg/40" : "bg-accent") : "bg-danger"}`} />
              {valid ? (ticket.checkedInAt ? "Used" : "Valid") : "Cancelled"}
            </p>
          </div>
        </Reveal>

        <div className="mt-6 grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_19rem] xl:gap-x-16">
        <Reveal immediate y={30} delay={0.1}>
          <Tilt max={3}>
            <article className="grid grid-cols-1 border border-fg/20 bg-surface md:grid-cols-[1fr_auto_auto]">
              <div className="order-3 p-6 sm:p-10 md:order-1">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <span className="font-mono text-xs uppercase tracking-widest text-muted">
                    Iphe Clan · Admit one
                  </span>
                  <span className="font-mono text-xs uppercase tracking-widest text-muted">
                    {ticket.productName}
                  </span>
                </div>
                <h1
                  className="mt-8 font-display uppercase leading-[0.92] tracking-tight text-fg"
                  style={{ fontSize: "clamp(3rem, 9vw, 6rem)" }}
                >
                  {titleLines(event.title).map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </h1>
                <dl className="mt-10 border-t border-line">
                  {rows.map(([term, value]) => (
                    <div key={term} className="flex items-baseline justify-between gap-6 border-b border-line py-4">
                      <dt className="font-mono text-xs uppercase tracking-widest text-muted">{term}</dt>
                      <dd className={`text-right font-sans text-base text-fg ${term === "Name" ? "font-semibold" : "font-medium"}`}>
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="ticket-tear order-2 md:hidden" aria-hidden />
              <div className="ticket-tear-v order-2 hidden md:block" aria-hidden />

              <div className="order-1 flex flex-col items-center justify-center gap-5 p-6 sm:p-10 md:order-3">
                {valid && qr ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qr}
                      alt="Your ticket's QR code. Show this at the door."
                      width={280}
                      height={280}
                      className={`h-auto w-full max-w-[280px] bg-[#FAFAFA] p-3 ${ticket.checkedInAt ? "opacity-40" : ""}`}
                    />
                    <p className="flex flex-col items-center gap-1.5 font-mono text-sm tracking-[0.25em] text-fg">
                      <span className="text-xs uppercase tracking-widest text-muted">Ticket code</span>
                      {formatTicketCode(ticket.code)}
                    </p>
                    <p className="max-w-[260px] text-center font-mono text-xs uppercase leading-relaxed tracking-widest text-muted">
                      {ticket.checkedInAt
                        ? `Checked in · ${formatDateTime(ticket.checkedInAt, event.timezone)}`
                        : (
                          <>
                            Show at the door
                            <br />
                            Brightness up
                          </>
                        )}
                    </p>
                  </>
                ) : (
                  <div className="max-w-[260px] py-10 text-center">
                    <p className="font-display text-4xl uppercase leading-none tracking-tight text-fg">Not valid</p>
                    <p className="mt-4 font-sans text-sm text-fg/65">
                      This ticket was cancelled when its order was refunded.
                    </p>
                  </div>
                )}
              </div>
            </article>
          </Tilt>
        </Reveal>
        {valid ? (
          <aside className="lg:pt-2">
            <Reveal immediate delay={0.25}>
              <div className="flex flex-col gap-7">
                <p className="max-w-xl font-sans text-base leading-relaxed text-fg/70">
                  The QR code is the ticket: whoever shows it first gets in.
                  Keep it to yourself. Bookmark this page or screenshot it so
                  you have it at the door, even with no signal.
                </p>
                {/* Two ways to have it on the day without hunting for an email. */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" data-cursor="hover" className={action}>
                    <MessageCircle size={15} strokeWidth={1.5} />
                    WhatsApp it
                  </a>
                  <SaveWallpaper src={`/t/${ticket.code}/wallpaper`} className={action} />
                </div>
                <p className="-mt-3 max-w-xl font-sans text-sm leading-relaxed text-fg/55">
                  WhatsApp it to yourself (open &ldquo;Message yourself&rdquo;), or set it as your lock screen for the day.
                </p>
                {calendar || maps ? (
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                    <CopyLink className={`${action} col-span-2 lg:col-span-1`} />
                    {calendar ? (
                      <a href={calendar} download={`${event.slug}.ics`} data-cursor="hover" className={action}>
                        <CalendarPlus size={15} strokeWidth={1.5} />
                        Add to calendar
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
            </Reveal>
          </aside>
        ) : null}
        </div>

        {valid ? (
          <>
            <Reveal className="mt-20 border-t border-line pt-16 md:mt-28 md:pt-24">
              <ShareCard src={`/t/${ticket.code}/card`} eventTitle={event.title} />
            </Reveal>
          </>
        ) : null}
      </div>
      </div>
    </main>
  );
}
