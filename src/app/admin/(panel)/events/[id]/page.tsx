import Link from "next/link";
import { requireAdmin } from "@/lib/commerce/auth";
import { notFound } from "next/navigation";
import EventForm from "@/components/admin/EventForm";
import Switch from "@/components/admin/Switch";
import GiveTickets from "@/components/admin/GiveTickets";
import ThanksPanel from "@/components/admin/ThanksPanel";
import { GUEST_MAX } from "@/lib/commerce/service";
import { resendEnv } from "@/lib/commerce/env";
import { btnGhost, card, h1, label } from "@/components/admin/ui";
import { formatMoney, isoToZonedInput } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { publishBlockers } from "@/lib/commerce/service";
import { setEventStatusAction } from "../../../actions";

type Props = { params: { id: string }; searchParams: { blocked?: string } };

export default async function EventEditPage({ params, searchParams }: Props) {
  const admin = requireAdmin();
  const repo = await getRepo();
  const isNew = params.id === "new";
  const event = isNew ? null : await repo.getEvent(params.id).catch(() => null);
  if (!isNew && !event) notFound();

  const tickets = event ? await repo.listProducts({ eventId: event.id, kind: "ticket" }) : [];
  const blockers = event ? publishBlockers(event, tickets) : [];
  const on = event?.status === "published";
  // People scanned in, one per email address: who a thank-you would reach.
  const checkedIn = event
    ? new Set(
        (await repo.listGuests({ eventId: event.id }).catch(() => []))
          .filter((g) => g.checkedInAt && g.status !== "void" && g.email)
          .map((g) => g.email.trim().toLowerCase())
      ).size
    : 0;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-10">
      <div>
        <Link href="/admin/events" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-fg">
          ← Events
        </Link>
        <h1 className={`${h1} mt-4`}>{isNew ? "New event" : event!.title}</h1>
      </div>

      {event ? (
        <section className={`${card} p-5`}>
          <div className="flex items-center justify-between gap-5">
            <div>
              <p className="font-sans text-base text-fg">{on ? "Live on the site" : "Draft: not public"}</p>
              <p className="mt-1 font-sans text-sm text-muted">
                {on ? (
                  <Link href={`/events/${event.slug}`} className="underline underline-offset-4 decoration-fg/40 transition-colors hover:decoration-fg">
                    ipheclan.com/events/{event.slug}
                  </Link>
                ) : blockers.length === 0 ? (
                  "Everything needed is filled in. Flip the switch to publish."
                ) : (
                  "It can't go live until the list below is done."
                )}
              </p>
            </div>
            <Switch
              action={setEventStatusAction}
              on={on}
              label="Publish this event"
              fields={{ eventId: event.id, status: on ? "draft" : "published" }}
            />
          </div>
          {blockers.length > 0 ? (
            <ul
              className={`mt-5 flex flex-col gap-2 border-t pt-4 font-sans text-sm ${
                searchParams.blocked ? "border-danger text-danger" : "border-line text-muted"
              }`}
              role={searchParams.blocked ? "alert" : undefined}
            >
              {blockers.map((b) => (
                <li key={b}>· {b}</li>
              ))}
            </ul>
          ) : null}
          {!on ? (
            <div className="mt-5">
              <Link href={`/events/${event.slug}`} className={btnGhost}>
                Preview the page
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}

      {event ? (
        <section>
          <h2 className={label}>Tickets for this event</h2>
          <ul className="mt-3 border-t border-line">
            {tickets.map((t) => (
              <li key={t.id} className="border-b border-line">
                <Link href={`/admin/products/${t.id}`} className="flex items-center justify-between gap-4 py-4 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
                  <span className="font-sans text-base text-fg">{t.name}</span>
                  <span className="font-mono text-xs uppercase tracking-widest text-muted">
                    {t.priceMinor > 0 ? formatMoney(t.priceMinor, t.currency) : "No price"} · {t.stock} left · {t.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 font-sans text-sm text-muted">
            Tap a ticket to set its price and how many can be sold.
          </p>
        </section>
      ) : null}

      <section>
        <h2 className={`${label} mb-5`}>Details</h2>
        <EventForm
          values={{
            id: event?.id,
            title: event?.title ?? "",
            slug: event?.slug ?? "",
            summary: event?.summary ?? "",
            description: event?.description ?? "",
            startsAtLocal: event?.startsAt ? isoToZonedInput(event.startsAt, event.timezone) : "",
            timezone: event?.timezone ?? "Africa/Lagos",
            venue: event?.venue ?? "",
            address: event?.address ?? "",
            city: event?.city ?? "",
            country: event?.country ?? "",
            clientTodo: event?.clientTodo ?? "",
          }}
        />
      </section>

      {event && on && admin.role === "owner" ? (
        <GiveTickets eventId={event.id} left={tickets.reduce((n, t) => n + (t.status === "active" ? t.stock : 0), 0)} max={GUEST_MAX} />
      ) : null}

      {event ? (
        <ThanksPanel
          eventId={event.id}
          count={checkedIn}
          started={!!event.startsAt && new Date(event.startsAt).getTime() <= Date.now()}
          emailOn={!!resendEnv()}
        />
      ) : null}
    </div>
  );
}
