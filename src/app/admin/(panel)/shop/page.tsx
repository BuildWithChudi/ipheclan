import { safe } from "@/lib/commerce/alerts";
import Link from "next/link";
import { Plus } from "lucide-react";
import DeliveryForm from "@/components/admin/DeliveryForm";
import { PageHead, PaymentNotice } from "@/components/admin/Notices";
import Switch from "@/components/admin/Switch";
import { btnGhost, card, label, pill } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/commerce/auth";
import { formatMoney } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { unitsLeft } from "@/lib/commerce/service";
import { setShopVisibleAction } from "../../actions";

export default async function ShopAdminPage() {
  requireAdmin();
  const repo = await getRepo();
  await repo.expireOrders();
  const [settings, products, waiting] = await Promise.all([
    repo.getSettings(),
    repo.listProducts({ shopOnly: true }),
    safe("admin shop: waiting list", repo.listWaiting(), []),
  ]);
  // Per item: how many asked to hear about it, and how many are still to tell.
  const queue = new Map<string, { all: number; toTell: number }>();
  for (const w of waiting) {
    const q = queue.get(w.productId) ?? { all: 0, toTell: 0 };
    q.all++;
    if (!w.notifiedAt) q.toTell++;
    queue.set(w.productId, q);
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHead title="Shop" intro="Merch sold on its own, away from any event: what is on the shelf, how many, and where it can be posted.">
        <Link href="/admin/products/new" className={btnGhost}>
          <Plus size={14} /> New product
        </Link>
        <Link href="/shop" className={btnGhost} target="_blank">
          View shop
        </Link>
      </PageHead>

      <PaymentNotice />

      <div className={`${card} flex items-center justify-between gap-5 p-5 sm:p-6`}>
        <div className="min-w-0">
          <p className="font-sans text-base text-fg">Show the shop</p>
          <p className="mt-1 font-sans text-sm text-muted">
            {settings.shopVisible ? "Public at /shop." : "Hidden. Only admins can open /shop, to check how it looks."}
          </p>
        </div>
        <Switch
          action={setShopVisibleAction}
          on={settings.shopVisible}
          label="Show the shop"
          fields={{ visible: settings.shopVisible ? "0" : "1" }}
        />
      </div>

      <section>
        <h2 className={label}>On the shelf · {products.length}</h2>
        {products.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted">Nothing yet. Start with New product.</p>
        ) : (
          <ul className="mt-3 border-t border-line">
            {products.map((p) => {
              const left = unitsLeft(p);
              const q = queue.get(p.id);
              const tellNow = !!q?.toTell && left > 0 && p.status === "active";
              return (
                <li key={p.id} className="border-b border-line">
                  <Link href={`/admin/products/${p.id}`} className="flex items-center justify-between gap-4 py-4 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
                    <span className="flex min-w-0 items-center gap-4">
                      {p.photos[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.photos[0]} alt="" className="h-14 w-11 shrink-0 bg-line object-cover" />
                      ) : (
                        <span className="flex h-14 w-11 shrink-0 items-center justify-center border border-dashed border-fg/30 font-mono text-[10px] uppercase text-muted">
                          No photo
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate font-sans text-base text-fg">{p.name}</span>
                        <span className="mt-0.5 block truncate font-sans text-sm text-muted">
                          {formatMoney(p.priceMinor, p.currency)} · {left} in stock
                          {p.variants.length ? ` · ${p.variants.map((v) => `${v.name} ${v.stock}`).join(", ")}` : ""}
                        </span>
                        {q?.all ? (
                          <span className={`mt-1 block truncate font-mono text-xs uppercase tracking-widest ${tellNow ? "text-fg" : "text-muted"}`}>
                            {tellNow ? (
                              <>
                                <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" />
                                {q.toTell} waiting · tell them it&apos;s in
                              </>
                            ) : q.toTell ? (
                              `${q.toTell} waiting`
                            ) : (
                              `${q.all} told`
                            )}
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span
                      className={`${pill} shrink-0 ${
                        p.status === "active" ? (left > 0 ? "border-fg text-fg" : "border-muted text-muted") : "border-muted text-muted"
                      }`}
                    >
                      {p.status === "active" ? (left > 0 ? "On sale" : "Out of stock") : p.status}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className={label}>Delivery</h2>
        <p className="mb-4 mt-3 max-w-xl font-sans text-sm text-muted">
          The countries shop orders can be posted to, and what delivery costs to
          each, in {settings.currency}. Use two-letter codes: NG for Nigeria, GB
          for the UK, CA for Canada. Put 0 for free delivery.
        </p>
        <DeliveryForm
          currency={settings.currency}
          zones={settings.delivery.map((d) => ({ country: d.country, fee: String(d.feeMinor / 100) }))}
        />
      </section>
    </div>
  );
}
