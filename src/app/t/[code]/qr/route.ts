import QRCode from "qrcode";
import { requestOrigin } from "@/lib/commerce/app";
import { normalizeTicketCode } from "@/lib/commerce/codes";
import { getRepo } from "@/lib/commerce/repo";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The ticket's QR as a PNG, for the confirmation email. */
export async function GET(_request: Request, { params }: { params: { code: string } }) {
  const code = normalizeTicketCode(params.code);
  const ticket = code ? await (await getRepo()).getTicket(code) : null;
  if (!ticket) return new Response("Not found", { status: 404 });

  const png = await QRCode.toBuffer(`${requestOrigin()}/t/${ticket.code}`, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 480,
    color: { dark: "#0A0A0A", light: "#FAFAFA" },
  });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" },
  });
}
