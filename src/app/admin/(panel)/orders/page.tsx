import { isGuestOrderNumber } from "@/lib/commerce/codes";
import Link from "next/link";
import { PageHead } from "@/components/admin/Notices";
import { label, pill } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/commerce/auth";
import { formatDateTime, formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import type { OrderStatus } from "@/lib/commerce/types";

const STATUS_STYLE: Record<OrderStatus, string> = {
  paid: "border-fg text-fg",
  pending: "border-muted text-muted",
  expired: "border-line text-muted",
  refunded: "border-danger text-danger",
};
const FILTERS: { key: OrderStatus | "all"; name: string }[] = [
  { key: "all", name: "All" },
  { key: "paid", name: "Paid" },
  { key: "pending", name: "Paying now" },
  { key: "refunded", name: "Refunded" },
  { key: "expired", name: "Not finished" },
];

export default async function OrdersAdminPage({ searchParams }: { searchParams: { status?: string } }) {
  requireAdmin();
  const repo = await getRepo();
  await repo.expireOrders();
  const all = await repo.listOrders({ limit: 500 });
  const active = FILTERS.find((f) => f.key === searchParams.status)?.key ?? "all";
  const orders = active === "all" ? all : all.filter((o) => o.status === active);
  const count = (key: OrderStatus | "all") => (key === "all" ? all.length : all.filter((o) => o.status === key).length);

  return (
    <div className="flex flex-col gap-8">
      <PageHead title="Orders" intro="Every purchase, newest first. Open one to see its tickets, resend it, or refund it." />

      <nav aria-label="Filter orders" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/admin/orders" : `/admin/orders?status=${f.key}`}
            aria-current={active === f.key ? "true" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 font-sans text-sm transition-colors ${
              active === f.key ? "border-fg bg-fg text-bg" : "border-line text-muted hover:border-fg/50 hover:text-fg"
            }`}
          >
            {f.name}
            <span className="tabular-nums opacity-70">{count(f.key)}</span>
          </Link>
        ))}
      </nav>

      <section>
        <h2 className={label}>
          {orders.length} {orders.length === 1 ? "order" : "orders"}
        </h2>
        {orders.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted">Nothing here yet.</p>
        ) : (
          <ul className="mt-3 border-t border-line">
            {orders.map((o) => (
              <li key={o.id} className="border-b border-line">
                <Link href={`/admin/orders/${o.id}`} className="flex items-center justify-between gap-4 py-4 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
                  <div className="min-w-0">
                    <p className="truncate font-sans text-base text-fg">
                      {o.customerName} <span className="text-muted">· {o.number}</span>
                    </p>
                    <p className="mt-1 truncate font-sans text-sm text-muted">
                      {o.itemSummary.replace(/(\d+) x /g, "$1 × ")} · {formatDateTime(o.createdAt)}
                    </p>
                    {o.attention ? <p className="mt-1 font-sans text-sm text-danger">Needs you: {o.attention}</p> : null}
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
