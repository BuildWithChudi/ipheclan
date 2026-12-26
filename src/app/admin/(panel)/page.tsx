import { isGuestOrderNumber } from "@/lib/commerce/codes";
import Link from "next/link";
import { requireAdmin } from "@/lib/commerce/auth";
import { RoomBar, SalesByDay, type DayBar } from "@/components/admin/Charts";
import { btnGhost, btnPrimary, card, label, pill, pillOn } from "@/components/admin/ui";
import { formatDateTime, formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import type { OrderStatus } from "@/lib/commerce/types";

const STATUS_STYLE: Record<OrderStatus, string> = {
  paid: "border-fg text-fg",
  pending: "border-muted text-muted",
  expired: "border-line text-muted",
  refunded: "border-danger text-danger",
};

function Stat({ name, value, sub }: { name: string; value: string; sub?: string }) {
  return (
    <div className={`${card} flex h-full flex-col gap-6 p-5`}>
      <p className={label}>{name}</p>
      <div>
        <p
          className="break-words font-display leading-none tracking-tight text-fg tabular-nums"
          style={{ fontSize: value.length > 6 ? "clamp(1.75rem, 8.5vw, 3.25rem)" : "clamp(3rem, 5vw, 3.75rem)" }}
        >
          {value}
        </p>
        {sub ? <p className="mt-2 font-sans text-sm text-muted">{sub}</p> : null}
      </div>
    </div>
  );
}

/**
 * One honest sentence about where things stand: how long to go and how the
 * room is filling. Facts from the database only, nothing made up.
 */
function homeNudge(
  e: { title: string; startsAt: string | null; sold: number; left: number; live: boolean } | null,
  today: number,
  todayKey: string,
  dayKey: (d: Date) => string
): string | null {
  if (!e) return "No event yet. Add one under Events.";
  const room = e.sold + e.left;
  const name = e.title.replace(/\s+·\s+/g, ", ");
  let when = "";
  if (e.startsAt) {
    const start = new Date(e.startsAt);
    const key = dayKey(start);
    const days = Math.round((Date.parse(`${key}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / 86_400_000);
    when =
      days < 0 ? `${name} is done.` : days === 0 ? `${name} is today. The door screen is the yellow button.` : days === 1 ? `${name} is tomorrow.` : `${days} days to ${name}.`;
    if (days < 0) return `${when} ${e.sold} ${e.sold === 1 ? "person" : "people"} had a ticket.`;
  }
  if (!e.live) return `${when} It is still a draft, so nobody can buy yet.`.trim();
  const sales =
    room > 0 && e.left === 0
      ? "Sold out. Every spot is taken."
      : e.sold === 0
        ? "No tickets sold yet. The first one is the hardest."
        : e.left <= 5
          ? `${e.left} ${e.left === 1 ? "spot" : "spots"} left. Nearly there.`
          : e.sold * 2 >= room
            ? `Past halfway: ${e.sold} of ${room} sold.`
            : `${e.sold} sold so far${today > 0 ? `, ${today} of them today` : ""}.`;
  return `${when} ${sales}`.trim();
}

export default async function AdminHome() {
  requireAdmin();
  const repo = await getRepo();
  await repo.expireOrders();
  const [stats, allOrders, flagged, settings] = await Promise.all([
    repo.getStats(),
    repo.listOrders({ limit: 500 }),
    repo.listOrders({ attentionOnly: true, limit: 20 }),
    repo.getSettings(),
  ]);

  const live = stats.events.filter((e) => e.status === "published");
  const focus = live[0] ?? stats.events[0];
  const orders = allOrders.slice(0, 6);

  // Tickets sold per day in Lagos time, for the last two weeks.
  const TZ = "Africa/Lagos";
  const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
  const dayLabel = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }).format(d);
  const perDay = new Map<string, number>();
  for (const o of allOrders) {
    if (o.status !== "paid") continue;
    const key = dayKey(new Date(o.paidAt ?? o.createdAt));
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const todayKey = dayKey(new Date());
  const days: DayBar[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86_400_000);
    const key = dayKey(d);
    return { key, label: dayLabel(d), count: perDay.get(key) ?? 0, isToday: key === todayKey };
  });
  const today = perDay.get(todayKey) ?? 0;
  // A chart of one bar says nothing. Wait until sales span three days.
  const activeDays = days.filter((d) => d.count > 0).length;
  const capacity = focus ? focus.sold + focus.left : 0;
  const soldPct = capacity > 0 ? Math.round((focus!.sold / capacity) * 100) : 0;

  const money = stats.moneyIn.length
    ? stats.moneyIn.map((m) => formatMoney(m.amountMinor, m.currency)).join(" + ")
    : formatMoney(0, settings.currency);

  // A line that knows what day it is. Lagos time, like everything else here.
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
  const hello = hour < 5 ? "Still up." : hour < 12 ? "Good morning." : hour < 17 ? "Good afternoon." : "Good evening.";
  const dateLine = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const focusEvent = focus ? await repo.getEvent(focus.eventId).catch(() => null) : null;
  const nudge = homeNudge(focus ? { title: focus.title, startsAt: focusEvent?.startsAt ?? null, sold: focus.sold, left: focus.left, live: focus.status === "published" } : null, today, todayKey, dayKey);

  return (
    <div className="flex flex-col gap-10">
      <header>
        <p className={label}>{dateLine} · Lagos</p>
        <h1 className="mt-3 font-display text-5xl uppercase leading-[0.95] tracking-tight text-fg sm:text-6xl">{hello}</h1>
        {nudge ? <p className="mt-3 max-w-xl font-sans text-base leading-relaxed text-muted">{nudge}</p> : null}
      </header>
      <section className="grid grid-cols-2 gap-3 lg:flex lg:flex-wrap">
        <Link href="/admin/door" className={`${btnPrimary} col-span-2`}>
          Open door scanner
        </Link>
        {live[0] ? (
          <Link href={`/admin/events/${live[0].eventId}`} className={btnGhost}>
            Edit event
          </Link>
        ) : null}
        <Link href="/admin/guests" className={btnGhost}>
          Guest list
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="col-span-2 md:col-span-1">
          <Stat name="Money in" value={money} sub={`${stats.paidOrders} paid ${stats.paidOrders === 1 ? "order" : "orders"}`} />
        </div>
        <Stat name="Waitlist" value={String(focus?.waitlist ?? 0)} sub={today > 0 ? `${today} sold today` : "No sales yet today"} />
        <Stat name="Contacts" value={String(stats.fans)} sub="Buyers and waitlist sign-ups" />
      </section>

      {focus && capacity > 0 ? (
        <section className={`grid grid-cols-1 gap-3 ${activeDays >= 3 ? "md:grid-cols-2" : ""}`}>
          <div className={`${card} p-5 sm:p-6`}>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className={label}>The room</h2>
              <p className="font-mono text-xs uppercase tracking-widest text-fg">{soldPct}% sold</p>
            </div>
            <p className="mt-6 font-display text-5xl leading-none tracking-tight text-fg tabular-nums">
              {focus.sold}
              <span className="text-muted"> / {capacity}</span>
            </p>
            <div className="mt-6">
              <RoomBar sold={focus.sold} checkedIn={focus.checkedIn} capacity={capacity} />
            </div>
          </div>
          {activeDays >= 3 ? (
          <div className={`${card} p-5 sm:p-6`}>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className={label}>Orders a day</h2>
              <p className="font-mono text-xs uppercase tracking-widest text-muted">Last 14 days</p>
            </div>
            <div className="mt-6">
              <SalesByDay days={days} />
            </div>
          </div>
          ) : null}
        </section>
      ) : null}

      {flagged.length > 0 ? (
        <section>
          <h2 className={`${label} text-danger`}>Needs you · {flagged.length}</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {flagged.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="block border border-danger/60 p-4 transition-[border-color,transform] duration-200 hover:-translate-y-px hover:border-fg/50">
                  <p className="font-sans text-base text-fg">
                    {o.customerName} · {o.number}
                  </p>
                  <p className="mt-1 font-sans text-sm text-muted">{o.attention}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className={label}>Events</h2>
        {stats.events.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted">No events yet. Add one in Setup.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {stats.events.map((e) => (
              <li key={e.eventId}>
                <Link href={`/admin/events/${e.eventId}`} className={`${card} block p-5 transition-[border-color,transform] duration-200 hover:-translate-y-px hover:border-fg/50`}>
                  <div className="flex items-start justify-between gap-4">
                    <p className="font-display text-3xl uppercase leading-none tracking-tight">{e.title.replace(/\s+·\s+/g, ", ")}</p>
                    <span className={`${pill} shrink-0 ${e.status === "published" ? pillOn : "border-muted text-muted"}`}>
                      {e.status === "published" ? "Live" : "Draft"}
                    </span>
                  </div>
                  <p className="mt-4 font-sans text-sm text-muted">
                    {e.sold} sold · {e.left} left · {e.checkedIn} checked in · {e.waitlist} on the waitlist
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className={label}>Latest orders{allOrders.length > 6 ? ` · 6 of ${allOrders.length}` : ""}</h2>
          <Link href="/admin/orders" className="font-mono text-xs uppercase tracking-widest text-fg underline underline-offset-4 decoration-fg/40 transition-colors hover:decoration-fg">
            All orders
          </Link>
        </div>
        {orders.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted">No orders yet.</p>
        ) : (
          <ul className="mt-3 border-t border-line">
            {orders.map((o) => (
              <li key={o.id} className="border-b border-line">
                <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-4 py-4 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
                  <div className="min-w-0">
                    <p className="truncate font-sans text-base text-fg">{o.customerName}</p>
                    <p className="mt-1 truncate font-sans text-sm text-muted">
                      {o.itemSummary.replace(/(\d+) x /g, "$1 × ")} · {formatDateTime(o.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="font-sans text-base text-fg tabular-nums">{isGuestOrderNumber(o.number) ? "Guest" : formatMoney(o.totalMinor, o.currency)}</span>
                    <span className={`${pill} ${STATUS_STYLE[o.status]}`}>{o.status}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
