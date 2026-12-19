import { getAdmin } from "@/lib/commerce/auth";
import { getRepo } from "@/lib/commerce/repo";

export const dynamic = "force-dynamic";

// A cell starting with = + - or @ is run as a formula by Excel and Sheets.
// Fans type their own names, so neutralise those with a leading apostrophe.
function cell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  // (A phone number like +2348012345678 is harmless, and he needs it intact.)
  if (/^[=+\-@\t\r]/.test(s) && !/^\+\d[\d ]*$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(header: string[], rows: unknown[][]) {
  // The BOM makes Excel read names with accents correctly.
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export async function GET(request: Request, { params }: { params: { kind: string } }) {
  if (getAdmin()?.role !== "owner") return new Response("Sign in first.", { status: 401 });
  const repo = await getRepo();
  const stamp = new Date().toISOString().slice(0, 10);
  let body: string;
  let name: string;

  if (params.kind === "guests") {
    const eventId = new URL(request.url).searchParams.get("event") ?? undefined;
    const guests = await repo.listGuests({ eventId });
    name = `iphe-guest-list-${stamp}.csv`;
    body = csv(
      ["Name", "Email", "Phone", "City", "Instagram", "Ticket", "Ticket code", "Status", "Checked in at", "Merch to collect", "Order"],
      guests.map((g) => [
        g.holderName, g.email, g.phone, g.city, g.instagram, g.productName, g.ticketCode,
        g.status === "void" ? "refunded" : g.checkedInAt ? "checked in" : "not yet in",
        g.checkedInAt ?? "", g.addOns, g.orderNumber,
      ])
    );
  } else if (params.kind === "fans") {
    const fans = await repo.listFans();
    name = `iphe-fan-list-${stamp}.csv`;
    body = csv(
      ["Name", "Email", "Phone", "City", "Country", "Instagram", "OK to message", "Said yes on", "How they joined", "Waiting for", "Orders", "First seen"],
      fans.map((f) => [
        f.name, f.email, f.phone, f.city, f.country, f.instagram,
        f.marketingConsent ? "yes" : "no", f.consentAt ?? "", f.source, (f.waitingFor ?? []).join("; "), f.paidOrders, f.createdAt,
      ])
    );
  } else {
    return new Response("Not found", { status: 404 });
  }

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
