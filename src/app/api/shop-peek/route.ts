import { NextResponse } from "next/server";
import { safe } from "@/lib/commerce/alerts";
import { getRepo } from "@/lib/commerce/repo";

export const dynamic = "force-dynamic";

/**
 * What the shop tab on the edge of the page needs: is the shop switched on,
 * and what is in it. Nothing here is private. Cached for a minute at the
 * edge, so flipping the shop switch shows up within that.
 */
export async function GET() {
  const body = await safe(
    "api/shop-peek",
    (async () => {
      const repo = await getRepo();
      const { shopVisible } = await repo.getSettings();
      if (!shopVisible) return { visible: false, items: [] as { name: string; image: string | null }[] };
      const products = await repo.listProducts({ shopOnly: true, activeOnly: true });
      return {
        visible: products.length > 0,
        items: products.slice(0, 3).map((p) => ({ name: p.name, image: p.photos[0] ?? null })),
      };
    })(),
    { visible: false, items: [] }
  );
  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
  });
}
