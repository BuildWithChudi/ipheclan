import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SubmitCTA from "@/components/commerce/SubmitCTA";
import HoldTimer from "@/components/commerce/HoldTimer";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { paymentProviderName } from "@/lib/commerce/env";
import { formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { mockPayAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mock payment",
  robots: { index: false, follow: false },
};

const SCENARIOS = [
  { id: "pay", label: "Pay", variant: "primary", note: "The normal path: one signed webhook, order becomes paid." },
  { id: "twice", label: "Pay, webhook sent twice", variant: "ghost", note: "Providers retry. Still one ticket, one email." },
  { id: "wrong", label: "Pay the wrong amount", variant: "ghost", note: "Order stays unpaid and is flagged for the admin." },
  { id: "fail", label: "Payment fails", variant: "ghost", note: "Order stays pending and the hold runs out." },
] as const;

/** Development stand-in for a payment provider's hosted checkout page. */
export default async function MockPayPage({ params }: { params: { id: string } }) {
  if (paymentProviderName() !== "mock") notFound();
  const repo = await getRepo();
  const order = await repo.getOrder(params.id).catch(() => null);
  if (!order) notFound();

  return (
    <main className="min-h-screen bg-bg px-6 pb-24 pt-36 md:px-10 md:pt-48">
      <div className="mx-auto max-w-2xl">
        <p className={eyebrow}>Mock payment · No money moves</p>
        <h1 className={`mt-8 ${displayHeading}`} style={{ fontSize: "clamp(3.5rem, 12vw, 8rem)" }}>
          {formatMoney(order.totalMinor, order.currency)}
        </h1>
        <div className="mt-6">
          <HoldTimer until={order.reservedUntil} serverNow={Date.now()} />
        </div>
        <p className="mt-6 font-sans text-base text-muted sm:text-lg">
          Order {order.number} for {order.customer.name}. This page stands in for
          the real payment provider while one is being chosen. It only exists
          when <code className="font-mono text-fg">PAYMENT_PROVIDER</code> is{" "}
          <code className="font-mono text-fg">mock</code>.
        </p>

        <ul className="mt-12 flex flex-col border-t border-line">
          {SCENARIOS.map((s) => (
            <li key={s.id} className="border-b border-line py-6">
              <form action={mockPayAction} className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="scenario" value={s.id} />
                <p className="max-w-xs font-sans text-sm text-muted">{s.note}</p>
                <SubmitCTA variant={s.variant} pendingLabel="Sending webhook">
                  {s.id === "pay" ? `Pay ${formatMoney(order.totalMinor, order.currency)}` : s.label}
                </SubmitCTA>
              </form>
            </li>
          ))}
        </ul>

        <p className="mt-8 font-sans text-sm text-muted">
          Or close this tab without paying: the hold is released after 15 minutes.
        </p>
      </div>
    </main>
  );
}
