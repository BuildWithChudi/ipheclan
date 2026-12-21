import { paymentMerchantName, paymentProviderName } from "@/lib/commerce/env";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import CheckoutForm, { type CheckoutLine } from "@/components/commerce/CheckoutForm";
import MagneticCTA from "@/components/MagneticCTA";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { CurrencyProvider } from "@/components/commerce/Currency";
import { checkoutOpen, paymentLabel } from "@/lib/commerce/app";
import { FEE_PAID_BY_BUYER } from "@/lib/commerce/display";
import { getCurrencyState } from "@/lib/commerce/currency";
import { countryName, formatEventDate, formatEventTime } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { eventAvailability, unitsLeft } from "@/lib/commerce/service";
import type { Product } from "@/lib/commerce/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Record<string, string | string[] | undefined> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const toLine = (p: Product): CheckoutLine => ({
  productId: p.id,
  name: p.name,
  priceMinor: p.priceMinor,
  maxPerOrder: p.maxPerOrder,
  left: p.stock,
  variants: p.variants.map((v) => ({ id: v.id, name: v.name, stock: v.stock })),
  photo: p.photos[0] ?? null,
});

function Closed({ heading, body, href, cta }: { heading: string; body: string; href: string; cta: string }) {
  return (
    <main className="flex min-h-screen flex-col items-start justify-center bg-bg px-6 py-36 md:px-10">
      <div className="mx-auto w-full max-w-7xl">
        <p className={eyebrow}>Checkout</p>
        <h1 className={`mt-8 ${displayHeading}`} style={{ fontSize: "clamp(3rem, 9vw, 8rem)" }}>
          {heading}
        </h1>
        <p className="mt-6 max-w-md font-sans text-base text-muted sm:text-lg">{body}</p>
        <div className="mt-10">
          <MagneticCTA variant="ghost" href={href}>
            {cta}
          </MagneticCTA>
        </div>
      </div>
    </main>
  );
}

export default async function CheckoutPage({ searchParams }: Props) {
  const repo = await getRepo();
  const feeOnTop = FEE_PAID_BY_BUYER && paymentProviderName() === "paystack";
  const eventSlug = one(searchParams.event);
  const productSlug = one(searchParams.product);
  const qty = Math.max(1, Math.min(20, Number.parseInt(one(searchParams.qty), 10) || 1));

  if (!checkoutOpen()) {
    return <Closed heading="Not open yet." body="Sales haven't opened yet. Check back soon." href="/events" cta="Back to events" />;
  }

  let form: React.ReactNode = null;
  let back = "/events";

  if (eventSlug) {
    const event = await repo.getEventBySlug(eventSlug);
    if (!event || event.status !== "published" || !event.startsAt || new Date(event.startsAt).getTime() <= Date.now()) {
      return <Closed heading="Not on sale." body="This event isn't taking orders." href="/events" cta="Back to events" />;
    }
    back = `/events/${event.slug}`;
    const live = await eventAvailability(repo, event.id);
    const wanted = one(searchParams.ticket);
    const ticket = live.tickets.find((t) => t.id === wanted && t.stock > 0) ?? live.tickets.find((t) => t.stock > 0);
    if (!ticket) redirect(`${back}#tickets`);

    form = (
      <CheckoutForm
        mode="event"
        title={event.title}
        subtitle={[`${formatEventDate(event.startsAt, event.timezone)}, ${formatEventTime(event.startsAt, event.timezone)}`, event.venue, event.city].filter(Boolean).join(" · ")}
        currency={ticket.currency}
        main={{ ...toLine(ticket), name: ticket.name }}
        initialQty={Math.min(qty, ticket.maxPerOrder, ticket.stock)}
        initialVariantId={null}
        addOns={live.addOns.filter((a) => unitsLeft(a) > 0 && a.currency === ticket.currency).map(toLine)}
        delivery={[]}
        payBy={paymentLabel()}
        merchantName={paymentMerchantName()}
        feeOnTop={feeOnTop}
      />
    );
  } else if (productSlug) {
    const settings = await repo.getSettings();
    await repo.expireOrders();
    const product = await repo.getProductBySlug(productSlug);
    back = "/shop";
    if (!settings.shopVisible || !product || product.kind !== "merch" || product.eventId || product.status !== "active" || product.priceMinor <= 0) {
      return <Closed heading="Not on sale." body="That isn't available right now." href="/" cta="Back to the site" />;
    }
    back = `/shop/${product.slug}`;
    if (unitsLeft(product) <= 0) redirect(back);
    if (settings.delivery.length === 0) {
      return <Closed heading="Delivery isn't set up." body="We can't take shop orders just yet." href={back} cta="Back" />;
    }
    const wanted = one(searchParams.variant);
    form = (
      <CheckoutForm
        mode="shop"
        payBy={paymentLabel()}
        merchantName={paymentMerchantName()}
        feeOnTop={feeOnTop}
        title={product.name}
        subtitle="Delivered to you"
        currency={product.currency}
        main={toLine(product)}
        initialQty={Math.min(qty, product.maxPerOrder)}
        initialVariantId={product.variants.find((v) => v.id === wanted && v.stock > 0)?.id ?? null}
        addOns={[]}
        delivery={settings.delivery.map((d) => ({ ...d, name: countryName(d.country) }))}
      />
    );
  } else {
    redirect("/events");
  }

  const money = await getCurrencyState();

  return (
    <CurrencyProvider initial={money}>
    <main className="min-h-screen bg-bg px-6 pb-24 pt-32 md:px-10 md:pb-32 md:pt-40">
      <div className="mx-auto max-w-7xl">
        <div className="flex items-end justify-between gap-6">
          <p className={eyebrow}>Checkout</p>
          <Link
            href={back}
            data-cursor="hover"
            className="font-mono text-xs uppercase tracking-widest text-muted transition-colors hover:text-fg"
          >
            ← Back
          </Link>
        </div>
        <h1 className={`mt-6 ${displayHeading}`} style={{ fontSize: "clamp(3rem, 8vw, 6.5rem)" }}>
          Almost in
        </h1>
        <div className="mt-14 md:mt-20">{form}</div>
      </div>
    </main>
    </CurrencyProvider>
  );
}
