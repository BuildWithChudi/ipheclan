import { safe } from "@/lib/commerce/alerts";
import Link from "next/link";
import { requireAdmin } from "@/lib/commerce/auth";
import { notFound } from "next/navigation";
import ProductForm from "@/components/admin/ProductForm";
import WaitingPanel from "@/components/admin/WaitingPanel";
import { resendEnv } from "@/lib/commerce/env";
import { unitsLeft } from "@/lib/commerce/service";
import { h1 } from "@/components/admin/ui";
import { getRepo } from "@/lib/commerce/repo";

export default async function ProductEditPage({ params }: { params: { id: string } }) {
  requireAdmin();
  const repo = await getRepo();
  const isNew = params.id === "new";
  await repo.expireOrders();
  const product = isNew ? null : await repo.getProduct(params.id).catch(() => null);
  if (!isNew && !product) notFound();
  const [events, settings, waiting] = await Promise.all([
    repo.listEvents(),
    repo.getSettings(),
    product ? safe("admin product: waiting list", repo.listWaiting({ productId: product.id }), []) : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div>
        <Link
          href={product?.eventId || product?.kind === "ticket" ? "/admin/events" : "/admin/shop"}
          className="font-mono text-xs uppercase tracking-widest text-muted hover:text-fg"
        >
          ← {product?.eventId || product?.kind === "ticket" ? "Events" : "Shop"}
        </Link>
        <h1 className={`${h1} mt-4`}>{isNew ? "New product" : product!.name}</h1>
      </div>
      {product && waiting.length > 0 ? (
        <WaitingPanel
          productId={product.id}
          people={waiting.map((w) => ({ email: w.email, name: w.name, told: !!w.notifiedAt }))}
          buyable={product.status === "active" && unitsLeft(product) > 0}
          emailOn={!!resendEnv()}
        />
      ) : null}
      <ProductForm
        key={product?.id ?? "new"}
        currency={product?.currency ?? settings.currency}
        events={events.map((e) => ({ id: e.id, title: e.title }))}
        values={{
          id: product?.id,
          kind: product?.kind ?? "merch",
          name: product?.name ?? "",
          slug: product?.slug ?? "",
          description: product?.description ?? "",
          price: product && product.priceMinor > 0 ? String(product.priceMinor / 100) : "",
          stock: product?.stock ?? 0,
          maxPerOrder: product?.maxPerOrder ?? 4,
          status: product?.status ?? "draft",
          eventId: product?.eventId ?? "",
          photos: product?.photos ?? [],
          variants: product?.variants.map((v) => ({ id: v.id, name: v.name, stock: v.stock })) ?? [],
        }}
      />
    </div>
  );
}
