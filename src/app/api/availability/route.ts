import { SHOW_SPOTS, publicLeft } from "@/lib/commerce/display";
import { NextResponse } from "next/server";
import { getRepo } from "@/lib/commerce/repo";
import { eventAvailability } from "@/lib/commerce/service";

export const dynamic = "force-dynamic";

/**
 * Live "spots left" for a published event. Polled by the event page and the
 * /live stream overlay. Returns counts only, never who bought.
 *   ?event=<slug>   a specific event
 *   (no params)     the next published event
 */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("event");
  const repo = await getRepo();

  const event = slug
    ? await repo.getEventBySlug(slug)
    : (await repo.listEvents({ publishedOnly: true })).find(
        (e) => e.startsAt && new Date(e.startsAt).getTime() > Date.now()
      ) ?? null;

  if (!event || event.status !== "published") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const live = await eventAvailability(repo, event.id);
  return NextResponse.json(
    {
      event: event.slug,
      // With counts hidden the browser learns "can I buy", never "how many".
      ...(SHOW_SPOTS ? { spotsLeft: live.spotsLeft } : { soldOut: live.spotsLeft <= 0 }),
      tickets: live.tickets.map((t) => ({ id: t.id, left: publicLeft(t.stock, t.maxPerOrder) })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
