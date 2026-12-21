import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SHOW_SPOTS } from "@/lib/commerce/display";
import LiveCount from "@/components/commerce/LiveCount";
import { getRepo } from "@/lib/commerce/repo";
import { eventAvailability } from "@/lib/commerce/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Spots left",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Record<string, string | string[] | undefined> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Stream overlay: a transparent page with just the spots-left number. Add it
 * to OBS / TikTok Live Studio as a browser source.
 *   /live                  next published event
 *   /live?event=<slug>     a specific event
 *   /live?label=1          adds the words "Spots left" under the number
 *   /live?color=EAFE07     number colour as hex (default off-white)
 */
export default async function LivePage({ searchParams }: Props) {
  // The count is private while SHOW_SPOTS is off, so the overlay is too.
  if (!SHOW_SPOTS) notFound();
  const repo = await getRepo();
  const slug = one(searchParams.event) || null;
  const event = slug
    ? await repo.getEventBySlug(slug)
    : (await repo.listEvents({ publishedOnly: true })).find(
        (e) => e.startsAt && new Date(e.startsAt).getTime() > Date.now()
      ) ?? null;
  const published = event?.status === "published" ? event : null;
  const initial = published ? (await eventAvailability(repo, published.id)).spotsLeft : null;
  const hex = one(searchParams.color).replace(/[^0-9a-f]/gi, "");
  const color = hex.length === 6 || hex.length === 3 ? `#${hex}` : "#FAFAFA";

  return (
    <main className="flex min-h-screen items-center p-[4vw]">
      {/* The site paints <html> and <body> near-black. Not here. */}
      <style>{"html,body{background:transparent!important}"}</style>
      <LiveCount
        slug={published?.slug ?? slug}
        initial={initial}
        label={one(searchParams.label) ? "Spots left" : null}
        color={color}
      />
    </main>
  );
}
