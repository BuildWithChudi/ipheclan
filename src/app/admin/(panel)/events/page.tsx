import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHead, PaymentNotice } from "@/components/admin/Notices";
import SampleEmail from "@/components/admin/SampleEmail";
import Switch from "@/components/admin/Switch";
import { resendEnv } from "@/lib/commerce/env";
import { btnGhost, card, label, pill, pillOn } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/commerce/auth";
import { formatDateTime, formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { publishBlockers, unitsLeft } from "@/lib/commerce/service";
import { setEventStatusAction } from "../../actions";

export default async function EventsAdminPage() {
  const admin = requireAdmin();
  const repo = await getRepo();
  await repo.expireOrders();
  const [events, products] = await Promise.all([repo.listEvents(), repo.listProducts()]);

  return (
    <div className="flex flex-col gap-10">
      <PageHead title="Events" intro="Each event, what is sold for it, and the switch that puts it on the site.">
        <Link href="/admin/events/new" className={btnGhost}>
          <Plus size={14} /> New event
        </Link>
      </PageHead>

      <PaymentNotice />

      {events.length === 0 ? (
        <p className="font-sans text-base text-muted">No events yet. Start with New event.</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {events.map((e) => {
            const mine = products.filter((p) => p.eventId === e.id);
            const tickets = mine.filter((p) => p.kind === "ticket");
            const blockers = publishBlockers(e, tickets);
            const on = e.status === "published";
            return (
              <li key={e.id} className={card}>
                <div className="flex flex-wrap items-start justify-between gap-5 p-5 sm:p-6">
                  <div className="min-w-0">
                    <p className="font-display text-3xl uppercase leading-none tracking-tight text-fg sm:text-4xl">
                      {e.title.replace(/\s+·\s+/g, ", ")}
                    </p>
                    <p className="mt-3 font-sans text-sm text-muted">
                      {e.startsAt ? formatDateTime(e.startsAt, e.timezone) : "No date yet"}
                      {e.venue ? ` · ${e.venue}` : ""}
                    </p>
                  </div>
                  <span className={`${pill} shrink-0 ${on ? pillOn : "border-muted text-muted"}`}>{on ? "Live" : "Draft"}</span>
                </div>

                <div className="flex items-center justify-between gap-5 border-t border-line p-5 sm:px-6">
                  <div className="min-w-0">
                    <p className="font-sans text-base text-fg">On the site</p>
                    <p className="mt-1 font-sans text-sm text-muted">
                      {on
                        ? "Live. Tickets are on sale."
                        : blockers.length > 0
                          ? `Draft. ${blockers.length} thing${blockers.length === 1 ? "" : "s"} to finish first: open Edit details.`
                          : "Draft. Ready to go live."}
                    </p>
                  </div>
                  <Switch
                    action={setEventStatusAction}
                    on={on}
                    label={`Publish ${e.title}`}
                    fields={{ eventId: e.id, status: on ? "draft" : "published" }}
                  />
                </div>

                <div className="border-t border-line p-5 sm:px-6">
                  <p className={label}>Sold for this event</p>
                  {mine.length === 0 ? (
                    <p className="mt-3 font-sans text-sm text-muted">Nothing yet. Add a ticket.</p>
                  ) : (
                    <ul className="mt-2">
                      {mine.map((p) => {
                        const left = unitsLeft(p);
                        return (
                          <li key={p.id} className="border-b border-line last:border-b-0">
                            <Link href={`/admin/products/${p.id}`} className="flex items-center justify-between gap-4 py-3.5 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
                              <span className="min-w-0">
                                <span className="block truncate font-sans text-base text-fg">{p.name}</span>
                                <span className="mt-0.5 block font-sans text-sm text-muted">
                                  {p.kind === "ticket" ? "Ticket" : "Add-on"} · {formatMoney(p.priceMinor, p.currency)} · {left} left
                                </span>
                              </span>
                              <span className={`${pill} shrink-0 ${p.status === "active" ? "border-fg text-fg" : "border-muted text-muted"}`}>
                                {p.status === "active" ? (left > 0 ? "On sale" : "Sold out") : p.status}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 border-t border-line p-5 sm:px-6">
                  <Link href={`/admin/events/${e.id}`} className={btnGhost}>
                    Edit details
                  </Link>
                  <Link href="/admin/products/new" className={btnGhost}>
                    <Plus size={14} /> Ticket or add-on
                  </Link>
                  {on ? (
                    <Link href={`/events/${e.slug}`} className={btnGhost} target="_blank">
                      View on site
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {admin.role === "owner" ? <SampleEmail to={admin.email} emailOn={!!resendEnv()} /> : null}
    </div>
  );
}
