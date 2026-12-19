import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PreviewBanner from "@/components/commerce/PreviewBanner";
import ProductBuy from "@/components/commerce/ProductBuy";
import Reveal from "@/components/commerce/Reveal";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { getAdmin } from "@/lib/commerce/auth";
import { CurrencyPicker, CurrencyProvider, Money } from "@/components/commerce/Currency";
import WaitlistForm from "@/components/commerce/WaitlistForm";
import Merch3D from "@/components/commerce/Merch3D";
import { merchKind } from "@/lib/commerce/merch";
import { countryName, formatMoney } from "@/lib/commerce/format";
import { getCurrencyState } from "@/lib/commerce/currency";
import { getRepo } from "@/lib/commerce/repo";
import { unitsLeft } from "@/lib/commerce/service";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const repo = await getRepo();
  const [settings, product] = await Promise.all([repo.getSettings(), repo.getProductBySlug(params.slug)]);
  if (!settings.shopVisible || !product) return { title: "Shop", robots: { index: false, follow: false } };
  return {
    title: product.name,
    description: product.description || `${product.name}. Official Iphe Clan merch.`,
    alternates: { canonical: `/shop/${product.slug}` },
  };
}

export default async function ProductPage({ params }: Props) {
  const repo = await getRepo();
  const settings = await repo.getSettings();
  const money = await getCurrencyState();
  if (!settings.shopVisible && !getAdmin()) notFound();

  await repo.expireOrders();
  const product = await repo.getProductBySlug(params.slug);
  if (!product || product.kind !== "merch" || product.eventId || product.status !== "active") notFound();

  const paragraphs = product.description.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  return (
    <CurrencyProvider initial={money}>
    <main className="min-h-screen bg-bg px-6 pb-24 pt-32 md:px-10 md:pb-40 md:pt-44">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/shop"
          data-cursor="hover"
          className="font-mono text-xs uppercase tracking-widest text-muted transition-colors hover:text-fg"
        >
          ← Shop
        </Link>

        <div className="mt-10 grid grid-cols-1 gap-12 md:grid-cols-2 md:gap-16 lg:gap-24">
          <Reveal immediate className="flex flex-col gap-4 md:sticky md:top-28 md:self-start">
            {product.photos.length > 0 ? (
              product.photos.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={src.slice(-40)}
                  src={src}
                  alt={i === 0 ? product.name : `${product.name}, view ${i + 1}`}
                  loading={i === 0 ? "eager" : "lazy"}
                  className="aspect-[4/5] w-full bg-line object-cover"
                />
              ))
            ) : merchKind(`${product.slug} ${product.name}`) ? (
              <>
              <div className="aspect-[4/5] w-full">
                <Merch3D kind={merchKind(`${product.slug} ${product.name}`)!} alt={`${product.name}, mock-up`} eager />
              </div>
              <p className="font-mono text-xs uppercase tracking-widest text-muted">Studio mock-up · Final piece may differ</p>
              </>
            ) : (
              <div className="flex aspect-[4/5] w-full items-center justify-center bg-line font-display text-8xl uppercase tracking-tight text-fg/10">
                Iphe
              </div>
            )}
          </Reveal>

          <Reveal immediate delay={0.1}>
            <h1 className={displayHeading} style={{ fontSize: "clamp(3rem, 7vw, 6rem)" }}>
              {product.name}
            </h1>
            <p className="mt-6 font-display text-4xl uppercase leading-none tracking-tight text-fg">
              {product.priceMinor > 0 ? (
                <Money amountMinor={product.priceMinor} currency={product.currency} stack />
              ) : (
                "Price soon"
              )}
            </p>
            <CurrencyPicker className="mt-5" />
            {paragraphs.length > 0 ? (
              <div className="mt-8 max-w-md space-y-4 font-sans text-base leading-relaxed text-muted">
                {paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            ) : null}

            <dl className="mt-8 border-t border-line">
              {(
                [
                  ["Sizes", product.variants.length > 0 ? product.variants.map((v) => v.name).join(", ") : "One size"],
                  ...(unitsLeft(product) > 0
                    ? [
                        ["In stock", `${unitsLeft(product)} left`],
                        ["Limit", `${product.maxPerOrder} per order`],
                      ]
                    : []),
                ] as string[][]
              ).map(([term, value]) => (
                <div key={term} className="flex items-baseline justify-between gap-6 border-b border-line py-3.5">
                  <dt className="font-mono text-xs uppercase tracking-widest text-muted">{term}</dt>
                  <dd className="text-right font-sans text-base font-medium text-fg">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-10">
              {product.priceMinor <= 0 || unitsLeft(product) <= 0 ? (
                <div>
                  <p className="font-display text-4xl uppercase leading-none tracking-tight text-fg">Out of stock.</p>
                  <p className="mb-8 mt-3 max-w-md font-sans text-base leading-relaxed text-fg/65">
                    Leave your details and we&apos;ll message you when it&apos;s in stock.
                  </p>
                  <WaitlistForm
                    productId={product.id}
                    cta="Tell me when it's in"
                    done="We'll message you when this is in stock."
                  />
                </div>
              ) : (
                <ProductBuy
                  slug={product.slug}
                  maxPerOrder={product.maxPerOrder}
                  left={product.stock}
                  variants={product.variants.map((v) => ({ id: v.id, name: v.name, stock: v.stock }))}
                />
              )}
            </div>

{settings.delivery.length > 0 ? (
              <>
            <dl className="mt-12 border-t border-line">
              <div className="flex items-baseline justify-between gap-6 border-b border-line py-4">
                <dt className="font-mono text-xs uppercase tracking-widest text-muted">Delivers to</dt>
                <dd className="text-right font-sans text-sm text-fg">
                  {settings.delivery.length > 0
                    ? settings.delivery
                        .map((d) => `${countryName(d.country)}${d.feeMinor > 0 ? ` (${formatMoney(d.feeMinor, settings.currency)})` : " (free)"}`)
                        .join(", ")
                    : "Not set yet"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 font-sans text-sm text-muted">
              We can only deliver to the countries listed.
            </p>
              </>
            ) : null}
          </Reveal>
        </div>
      </div>
      {!settings.shopVisible ? (
        <PreviewBanner>Shop is hidden · Only you can see this · Switch it on in admin</PreviewBanner>
      ) : null}
    </main>
    </CurrencyProvider>
  );
}
