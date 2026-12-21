import { requestOrigin } from "@/lib/commerce/app";
import { calendarIcs } from "@/lib/commerce/calendar";
import { normalizeTicketCode } from "@/lib/commerce/codes";
import { getRepo } from "@/lib/commerce/repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The event as a calendar file, for the "Add to calendar" link in the email. */
export async function GET(_request: Request, { params }: { params: { code: string } }) {
  const code = normalizeTicketCode(params.code);
  const repo = await getRepo();
  const ticket = code ? await repo.getTicket(code) : null;
  const event = ticket?.event ?? null;
  const ics = event ? calendarIcs(event, `${requestOrigin()}/t/${ticket!.code}`) : null;
  if (!ics || !event) return new Response("Not found", { status: 404 });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${event.slug}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
