import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { normalizeTicketCode } from "@/lib/commerce/codes";
import { formatEventDate } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { titleLines } from "@/lib/commerce/title";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Read once per server process. The file ships with the function (see
// outputFileTracingIncludes in next.config.mjs): no network fetch at request
// time, so the card cannot fail because a font CDN is slow.
let anton: Promise<Buffer> | null = null;
const loadAnton = () =>
  (anton ??= readFile(path.join(process.cwd(), "src/assets/fonts/Anton-Regular.ttf")));

/**
 * The share card: 1080x1920, sized for Instagram, TikTok and WhatsApp stories.
 * It deliberately carries NO QR code and NO ticket code, because fans post it
 * publicly and either of those would let a stranger walk in on their ticket.
 */
export async function GET(_request: Request, { params }: { params: { code: string } }) {
  const code = normalizeTicketCode(params.code);
  const ticket = code ? await (await getRepo()).getTicket(code) : null;
  if (!ticket || ticket.status !== "valid") return new Response("Not found", { status: 404 });

  const { event } = ticket;
  const first = (ticket.holderName.split(/\s+/)[0] || "").slice(0, 16);
  const when = event.startsAt ? formatEventDate(event.startsAt, event.timezone) : "";
  const lines = titleLines(event.title);
  const mono = { fontFamily: "sans-serif", letterSpacing: 9, textTransform: "uppercase" as const, fontWeight: 700 };
  const INK = "#0A0A0A";
  // Longer names get a smaller headline so the line never runs off the card.
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const titleSize = Math.min(140, Math.floor(1800 / longest));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#EAFE07",
          padding: "130px 84px 130px",
          fontFamily: "Anton",
          color: INK,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ ...mono, fontSize: 28 }}>Iphe Clan</span>
          <span style={{ ...mono, fontSize: 28 }}>Admit one</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ ...mono, fontSize: 34, marginBottom: 24 }}>
            {first ? `${first} is going` : "I'm going"}
          </span>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 400,
              lineHeight: 0.84,
              textTransform: "uppercase",
              letterSpacing: -8,
            }}
          >
            <span>I&apos;m</span>
            <span>In.</span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", width: "100%", height: 6, backgroundColor: INK, marginBottom: 44 }} />
          <div style={{ display: "flex", flexDirection: "column", fontSize: titleSize, lineHeight: 0.92, textTransform: "uppercase", letterSpacing: -1 }}>
            {lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </div>
          <span style={{ ...mono, fontSize: 30, marginTop: 40 }}>{when}</span>
          {event.venue ? <span style={{ ...mono, fontSize: 30, marginTop: 14 }}>{event.venue}</span> : null}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 64 }}>
            <span style={{ ...mono, fontSize: 28 }}>ipheclan.com/events</span>
            <div style={{ display: "flex", backgroundColor: INK, color: "#EAFE07", padding: "16px 26px", fontSize: 34, letterSpacing: 3, textTransform: "uppercase" }}>
              Get yours
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1920,
      fonts: [{ name: "Anton", data: await loadAnton(), weight: 400, style: "normal" }],
      headers: { "Cache-Control": "private, max-age=600" },
    }
  );
}
