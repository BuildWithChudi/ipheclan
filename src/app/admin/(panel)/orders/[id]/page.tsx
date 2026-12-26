import { isGuestOrderNumber } from "@/lib/commerce/codes";
import Link from "next/link";
import { requireAdmin } from "@/lib/commerce/auth";
import { notFound } from "next/navigation";
import { ConfirmSubmit, GhostSubmit } from "@/components/admin/FormBits";
import { card, h1, label, pill } from "@/components/admin/ui";
import { formatTicketCode } from "@/lib/commerce/codes";
import { countryName, formatDateTime, formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { clearAttentionAction, refundOrderAction, resendEmailAction } from "../../../actions";

const NOTES: Record<string, { text: string; bad?: boolean }> = {
  refunded: { text: "Done. The tickets are cancelled and the spots are back on sale." },
  sent: { text: "Confirmation email sent again." },
  send_failed: { text: "The email could not be sent. Check the email settings.", bad: true },
  not_paid: { text: "Only a paid order can do that.", bad: true },
  no_provider: { text: "No payment provider is connected, so the refund could not be sent.", bad: true },
  provider_failed: { text: "The payment provider refused the refund. Nothing was changed. Try again, or refund from their dashboard.", bad: true },
  not_found: { text: "That order no longer exists.", bad: true },
};

type Props = { params: { id: string }; searchParams: { note?: string } };

export default async function OrderPage({ params, searchParams }: Props) {
  requireAdmin();
  const repo = await getRepo();
  await repo.expireOrders();
  const order = await repo.getOrder(params.id).catch(() => null);
  if (!order) notFound();
  const note = searchParams.note ? NOTES[searchParams.note] : undefined;
  const c = order.customer;

  // Given by the organiser, nothing paid. Shown in its own words throughout.
  const guest = isGuestOrderNumber(order.number) && order.totalMinor === 0;
  const status = !guest ? order.status : order.status === "paid" ? "guest" : order.status === "refunded" ? "cancelled" : order.status;

  const facts: [string, string][] = [
    [guest ? "Given" : "Placed", formatDateTime(order.createdAt)],
    ["Status", guest ? (status === "guest" ? "Guest tickets, nothing charged" : status) : order.status],
  ];
  if (order.paidAt && !guest) facts.push(["Paid", formatDateTime(order.paidAt)]);
  if (order.refundedAt) facts.push([guest ? "Cancelled" : "Refunded", formatDateTime(order.refundedAt)]);
  if (order.status === "pending") facts.push(["Held until", formatDateTime(order.reservedUntil)]);
  if (order.provider) facts.push(["Paid through", order.provider]);
  if (guest && order.paymentRef) facts.push(["Given by", order.paymentRef.replace(/^guest:/, "")]);
  else if (order.paymentRef) facts.push(["Payment reference", order.paymentRef]);
  if (order.refundRef && !guest) facts.push(["Refund reference", order.refundRef]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div>
        <Link href="/admin" className="font-mono text-xs uppercase tracking-widest text-muted hover:text-fg">
          ← Home
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <h1 className={h1}>{order.number}</h1>
          <span
            className={`${pill} ${
              order.status === "paid" ? "border-fg text-fg" : order.status === "refunded" ? "border-danger text-danger" : "border-muted text-muted"
            }`}
          >
            {status}
          </span>
        </div>
      </div>

      {note ? (
        <p role="status" className={`border p-4 font-sans text-sm ${note.bad ? "border-danger/60 text-danger" : "border-line text-fg"}`}>
          {note.text}
        </p>
      ) : null}

      {order.attention ? (
        <section className="border border-danger/60 p-5">
          <h2 className={`${label} text-danger`}>Needs you</h2>
          <p className="mt-3 font-sans text-base text-fg">{order.attention}</p>
          <form action={clearAttentionAction} className="mt-4">
            <input type="hidden" name="orderId" value={order.id} />
            <GhostSubmit>Mark as dealt with</GhostSubmit>
          </form>
        </section>
      ) : null}

      <section className={`${card} p-5`}>
        <h2 className={label}>Buyer</h2>
        <p className="mt-3 font-sans text-xl text-fg">{c.name}</p>
        <ul className="mt-3 flex flex-col gap-1.5 font-sans text-base text-muted">
          <li>
            <a href={`mailto:${c.email}`} className="text-fg underline underline-offset-4 decoration-fg/40 transition-colors hover:decoration-fg">
              {c.email}
            </a>
          </li>
          <li>
            <a href={`tel:${c.phone}`} className="text-fg underline underline-offset-4 decoration-fg/40 transition-colors hover:decoration-fg">
              {c.phone}
            </a>
          </li>
          <li>{[c.city, c.country ? countryName(c.country) : ""].filter(Boolean).join(", ")}</li>
          {c.instagram ? <li>@{c.instagram}</li> : null}
          <li>{c.marketingConsent ? "Said yes to messages" : "Order messages only"}</li>
        </ul>
        {order.shipping ? (
          <p className="mt-4 border-t border-line pt-4 font-sans text-base text-muted">
            Deliver to: {order.shipping.address}, {order.shipping.city}
            {order.shipping.postcode ? `, ${order.shipping.postcode}` : ""}, {countryName(order.shipping.country)}
          </p>
        ) : null}
      </section>

      <section>
        <h2 className={label}>Items</h2>
        <dl className="mt-3 flex flex-col gap-3 border-t border-line pt-4 font-sans text-base">
          {order.items.map((i) => (
            <div key={i.id} className="flex justify-between gap-4">
              <dt className="text-fg">
                {i.quantity} × {i.name}
                {i.variantName ? ` (${i.variantName})` : ""}
              </dt>
              <dd className="text-fg tabular-nums">{formatMoney(i.unitPriceMinor * i.quantity, order.currency)}</dd>
            </div>
          ))}
          {order.deliveryMinor > 0 ? (
            <div className="flex justify-between gap-4 text-muted">
              <dt>Delivery</dt>
              <dd className="tabular-nums">{formatMoney(order.deliveryMinor, order.currency)}</dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
            <dt className={label}>Total</dt>
            <dd className="font-display text-3xl leading-none tracking-tight text-fg tabular-nums">
              {formatMoney(order.totalMinor, order.currency)}
            </dd>
          </div>
        </dl>
      </section>

      {order.tickets.length > 0 ? (
        <section>
          <h2 className={label}>Tickets</h2>
          <ul className="mt-3 border-t border-line">
            {order.tickets.map((t) => (
              <li key={t.code} className="flex items-center justify-between gap-4 border-b border-line py-4">
                <Link href={`/t/${t.code}`} className="font-mono text-sm tracking-widest text-fg underline underline-offset-4 decoration-fg/40 transition-colors hover:decoration-fg">
                  {formatTicketCode(t.code)}
                </Link>
                <span className="font-mono text-xs uppercase tracking-widest text-muted">
                  {t.status === "void" ? "Cancelled" : t.checkedInAt ? `In ${formatDateTime(t.checkedInAt)}` : "Not in yet"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className={label}>Record</h2>
        <dl className="mt-3 border-t border-line">
          {facts.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-6 border-b border-line py-3 font-sans text-sm">
              <dt className="text-muted">{k}</dt>
              <dd className="break-all text-right text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {order.status === "paid" ? (
        <section className="flex flex-col gap-4 border-t border-line pt-6">
          <form action={resendEmailAction}>
            <input type="hidden" name="orderId" value={order.id} />
            <GhostSubmit pending="Sending">Send the confirmation again</GhostSubmit>
          </form>
          <form action={refundOrderAction} className="flex flex-col gap-3">
            <input type="hidden" name="orderId" value={order.id} />
            {guest ? (
              <>
                <ConfirmSubmit confirm="Yes, cancel these guest tickets">Cancel these tickets</ConfirmSubmit>
                <p className="max-w-md font-sans text-sm text-muted">
                  These were given, not sold, so no money moves. The tickets stop working at the door and the spots go
                  back on sale. It can&apos;t be undone.
                </p>
              </>
            ) : (
              <>
                <ConfirmSubmit confirm={`Yes, refund ${formatMoney(order.totalMinor, order.currency)}`}>
                  Refund this order
                </ConfirmSubmit>
                <p className="max-w-md font-sans text-sm text-muted">
                  Sends all the money back, cancels the tickets, and puts the spots
                  back on sale. It can&apos;t be undone.
                </p>
              </>
            )}
          </form>
        </section>
      ) : null}
    </div>
  );
}
