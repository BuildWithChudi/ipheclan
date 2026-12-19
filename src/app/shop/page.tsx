import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { merchKind } from "@/lib/commerce/merch";
import { CurrencyPicker, CurrencyProvider } from "@/components/commerce/Currency";
import PreviewBanner from "@/components/commerce/PreviewBanner";
import Reveal from "@/components/commerce/Reveal";
import ShopIndex, { type ShopItem } from "@/components/commerce/ShopIndex";
import { displayHeading, eyebrow } from "@/components/commerce/ui";
import { getAdmin } from "@/lib/commerce/auth";
import { getCurrencyState } from "@/lib/commerce/currency";
import { getRepo } from "@/lib/commerce/repo";
import { unitsLeft } from "@/lib/commerce/service";

export const dynamic = "force-dynamic";

const title = "Shop";
const description = "Official Iphe Clan merch.";

export async function generateMetadata(): Promise<Metadata> {
  const { shopVisible } = await (await getRepo()).getSettings();
  return {
    title,
    description,
    alternates: { canonical: "/shop" },
    // Hidden until the switch is on, and kept out of search until then too.
    robots: shopVisible ? undefined : { index: false, follow: false },
    openGraph: { title: `${title} | Iphe`, description, url: "/shop", type: "website" },
  };
}

export default async function ShopPage() {
  const repo = await getRepo();
  const settings = await repo.getSettings();
  // The shop does not exist for the public until the admin switch is on.
  if (!settings.shopVisible && !getAdmin()) notFound();

  await repo.expireOrders();
  const products = await repo.listProducts({ shopOnly: true, activeOnly: true });

  const items: ShopItem[] = products.map((p) => {
    const art = merchKind(`${p.slug} ${p.name}`);
    // No price yet means it has never been on sale: "soon", not "sold out".
    const soon = p.priceMinor <= 0;
    const status: ShopItem["status"] = soon ? "soon" : unitsLeft(p) <= 0 ? "sold-out" : "available";
    return {
      slug: p.slug,
      name: p.name,
      image: p.photos[0] ?? (art ? `/merch/${art}.webp` : null),
      priceMinor: soon ? null : p.priceMinor,
      currency: p.currency,
      status,
      note: p.variants.length > 0 ? p.variants.map((v) => v.name).join(" · ") : "One size",
    };
  });
  const open = items.filter((i) => i.status === "available").length;
  const money = await getCurrencyState();

  return (
    <CurrencyProvider initial={money}>
    <main className="min-h-screen bg-bg px-6 pb-24 pt-32 md:px-10 md:pb-40 md:pt-44">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-16 xl:gap-x-24">
          <div>
            <Reveal immediate y={12}>
              <p className={eyebrow}>Shop · Official merch</p>
            </Reveal>
            <Reveal immediate y={40}>
              <h1 className={`mt-6 ${displayHeading}`} style={{ fontSize: "clamp(4rem, 12vw, 10.5rem)" }}>
                The Drop
              </h1>
            </Reveal>
          </div>
          <Reveal immediate delay={0.15} className="lg:pb-4">
            <p className="max-w-md text-balance font-sans text-lg font-medium leading-snug text-fg sm:text-xl">
              Official merch for the Iphe Clan.
            </p>
            <p className="mt-4 font-mono text-xs uppercase tracking-widest text-muted">
              {items.length} {items.length === 1 ? "piece" : "pieces"} · {open > 0 ? `${open} in stock` : "None in stock yet"}
            </p>
            <CurrencyPicker className="mt-7" />
          </Reveal>
        </div>

        {items.length === 0 ? (
          <Reveal immediate delay={0.2} className="mt-20 border-t border-line pt-12">
            <p className="font-sans text-base text-fg/65 sm:text-lg">Nothing on the rail right now.</p>
          </Reveal>
        ) : (
          <Reveal immediate delay={0.25} className="mt-14 md:mt-20">
            <ShopIndex items={items} />
          </Reveal>
        )}
      </div>
      {!settings.shopVisible ? (
        <PreviewBanner>Shop is hidden · Only you can see this · Switch it on in admin</PreviewBanner>
      ) : null}
    </main>
    </CurrencyProvider>
  );
}
