import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { requestOrigin } from "@/lib/commerce/app";
import { formatTicketCode, normalizeTicketCode } from "@/lib/commerce/codes";
import { formatEventDate, formatEventTime } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { titleLines } from "@/lib/commerce/title";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

let anton: Promise<Buffer> | null = null;
const loadAnton = () =>
  (anton ??= readFile(path.join(process.cwd(), "src/assets/fonts/Anton-Regular.ttf")));

/**
 * The ticket as a phone lock screen: 1170x2532. On the day the buyer wakes
 * the phone and the QR is already there, no unlocking, no signal needed.
 * The top third is left empty for the clock and the bottom strip for the
 * torch and camera buttons. Unlike the share card this one DOES carry the QR
 * code, so it is private: it is only linked from the ticket page itself.
 */
export async function GET(_request: Request, { params }: { params: { code: string } }) {
  const code = normalizeTicketCode(params.code);
  const ticket = code ? await (await getRepo()).getTicket(code) : null;
  if (!ticket || ticket.status !== "valid") return new Response("Not found", { status: 404 });

  const { event } = ticket;
  const qr = await QRCode.toDataURL(`${requestOrigin()}/t/${ticket.code}`, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 720,
    color: { dark: "#0A0A0A", light: "#FAFAFA" },
  });
  const lines = titleLines(event.title);
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const titleSize = Math.min(150, Math.floor(1700 / longest));
  const when = event.startsAt
    ? `${formatEventDate(event.startsAt, event.timezone)} · ${formatEventTime(event.startsAt, event.timezone)}`
    : "";
  const label = { letterSpacing: 8, textTransform: "uppercase" as const, fontSize: 30 };
  const FG = "#FAFAFA";
  const ACCENT = "#EAFE07";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          background: "#0A0A0A",
          color: FG,
          fontFamily: "Anton",
          // Clock above, torch and camera buttons below.
          padding: "900px 90px 330px",
        }}
      >
        <span style={{ ...label, color: ACCENT }}>Iphe Clan · Admit one</span>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            marginTop: 26,
            fontSize: titleSize,
            lineHeight: 0.95,
            textTransform: "uppercase",
            textAlign: "center",
          }}
        >
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </div>
        {when ? <span style={{ ...label, marginTop: 30, color: "#A3A3A3", fontSize: 26, letterSpacing: 5 }}>{when}</span> : null}

        <div style={{ display: "flex", marginTop: 60, padding: 22, background: FG }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={qr} width={620} height={620} />
        </div>
        <span style={{ marginTop: 36, fontSize: 54, letterSpacing: 12 }}>{formatTicketCode(ticket.code)}</span>
        <span style={{ ...label, marginTop: 18, color: "#A3A3A3", fontSize: 28, letterSpacing: 5 }}>
          {ticket.holderName.slice(0, 34)}
        </span>
      </div>
    ),
    {
      width: 1170,
      height: 2532,
      fonts: [{ name: "Anton", data: await loadAnton(), weight: 400, style: "normal" }],
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}
