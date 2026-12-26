import { Download, Search } from "lucide-react";
import Select from "@/components/ui/Select";
import { requireAdmin } from "@/lib/commerce/auth";
import Link from "next/link";
import { btnGhost, h1, input, label, pill, pillOn } from "@/components/admin/ui";
import { formatTicketCode, isGuestOrderNumber } from "@/lib/commerce/codes";
import { formatDateTime } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";

type Props = { searchParams: { q?: string; event?: string } };

export default async function GuestsPage({ searchParams }: Props) {
  requireAdmin("door");
  const repo = await getRepo();
  const q = (searchParams.q ?? "").slice(0, 60);
  const events = await repo.listEvents();
  const eventId = events.some((e) => e.id === searchParams.event) ? searchParams.event : undefined;
  const guests = await repo.listGuests({ q, eventId });
  const valid = guests.filter((g) => g.status === "valid");
  const inside = valid.filter((g) => g.checkedInAt).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={h1}>Guest list</h1>
          <p className="mt-3 font-mono text-xs uppercase tracking-widest text-muted">
            {valid.length} {valid.length === 1 ? "ticket" : "tickets"} · {inside} in
            {q ? ` · matching "${q}"` : ""}
          </p>
        </div>
        <a href={`/admin/export/guests${eventId ? `?event=${eventId}` : ""}`} className={btnGhost}>
          <Download size={14} /> CSV
        </a>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" role="search">
        <label htmlFor="q" className="sr-only">
          Search guests
        </label>
        <input id="q" name="q" type="search" defaultValue={q} placeholder="Name, email, phone or code" className={input} />
        {events.length > 1 ? (
          <Select
            name="event"
            defaultValue={eventId ?? ""}
            ariaLabel="Event"
            className="sm:w-64"
            options={[{ value: "", label: "All events" }, ...events.map((e) => ({ value: e.id, label: e.title }))]}
          />
        ) : null}
        <button type="submit" className={`${btnGhost} shrink-0`}>
          <Search size={14} /> Search
        </button>
      </form>

      {guests.length === 0 ? (
        <p className="font-sans text-sm text-muted">{q ? "Nobody matches that." : "No tickets sold yet."}</p>
      ) : (
        <ul className="border-t border-line">
          {guests.map((g) => (
            <li key={g.ticketCode} className="border-b border-line">
              <Link href={`/admin/orders/${g.orderId}`} className="flex items-start justify-between gap-4 py-4 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
                <div className="min-w-0">
                  <p className="truncate font-sans text-base text-fg">{g.holderName}</p>
                  <p className="mt-1 truncate font-sans text-sm text-muted">
                    {g.phone} · {g.email}
                  </p>
                  <p className="mt-1 truncate font-mono text-xs tracking-widest text-muted">
                    {formatTicketCode(g.ticketCode)}
                    {isGuestOrderNumber(g.orderNumber) ? " · Guest ticket" : ""}
                    {g.addOns ? ` · ${g.addOns}` : ""}
                  </p>
                </div>
                <span
                  className={`${pill} shrink-0 ${
                    g.status === "void"
                      ? "border-danger text-danger"
                      : g.checkedInAt
                        ? pillOn
                        : "border-muted text-muted"
                  }`}
                >
                  {g.status === "void" ? "Refunded" : g.checkedInAt ? `In ${formatDateTime(g.checkedInAt)}` : "Not in"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={label}>Tap a guest to see their order.</p>
    </div>
  );
}
