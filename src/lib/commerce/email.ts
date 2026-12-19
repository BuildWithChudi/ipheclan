import { formatTicketCode } from "./codes";
import { resendEnv } from "./env";
import { formatEventDate, formatEventTime, formatMoney } from "./format";
import type { EventRecord, OrderDetail } from "./types";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Builds the confirmation email for a paid order. Pure: easy to preview. */
export function buildOrderEmail(order: OrderDetail, event: EventRecord | null, siteUrl: string) {
  const first = order.customer.name.split(/\s+/)[0] || "there";
  const subject = event
    ? `Your ticket: ${event.title}`
    : `Order ${order.number} confirmed`;

  const when =
    event?.startsAt
      ? `${formatEventDate(event.startsAt, event.timezone)}, ${formatEventTime(event.startsAt, event.timezone)}`
      : "";
  const where = event ? [event.venue, event.address, event.city].filter(Boolean).join(", ") : "";

  const tickets = order.tickets
    .map((t) => {
      const url = `${siteUrl}/t/${t.code}`;
      return `
      <tr><td style="padding:24px 0;border-top:1px solid #1A1A1A">
        <img src="${url}/qr" width="180" height="180" alt="Ticket QR code" style="display:block;background:#FAFAFA;border:10px solid #FAFAFA">
        <p style="margin:16px 0 4px;font-family:monospace;font-size:14px;letter-spacing:2px;color:#FAFAFA">${formatTicketCode(t.code)}</p>
        <p style="margin:0"><a href="${url}" style="color:#EAFE07;font-family:monospace;font-size:12px;letter-spacing:2px;text-transform:uppercase">Open your ticket</a></p>
      </td></tr>`;
    })
    .join("");

  const lines = order.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;color:#FAFAFA">${i.quantity} &times; ${esc(i.name)}${
          i.variantName ? ` (${esc(i.variantName)})` : ""
        }</td><td align="right" style="padding:6px 0;color:#FAFAFA">${formatMoney(
          i.unitPriceMinor * i.quantity,
          order.currency
        )}</td></tr>`
    )
    .join("");

  const html = `<!doctype html><html><body style="margin:0;background:#0A0A0A;color:#FAFAFA;font-family:Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0A0A"><tr><td align="center" style="padding:40px 20px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="font-family:monospace;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#6B6B6B">Iphe Clan &middot; Order ${esc(order.number)}</td></tr>
    <tr><td style="padding:24px 0 8px;font-size:34px;font-weight:800;text-transform:uppercase;line-height:1">${
      event ? "You&rsquo;re in." : "Order confirmed."
    }</td></tr>
    <tr><td style="padding:0 0 24px;color:#9B9B9B;font-size:16px;line-height:1.5">
      ${esc(first)}, ${event ? `this is your ticket for <strong style="color:#FAFAFA">${esc(event.title)}</strong>.` : "thank you. Here is what you ordered."}
      ${when ? `<br>${esc(when)}` : ""}${where ? `<br>${esc(where)}` : ""}
    </td></tr>
    ${tickets}
    ${
      order.tickets.length
        ? `<tr><td style="padding:0 0 24px;color:#9B9B9B;font-size:13px;line-height:1.5">The QR code is the ticket. Show it at the door. Do not post it: anyone with it can get in as you.</td></tr>`
        : ""
    }
    <tr><td style="border-top:1px solid #1A1A1A;padding-top:16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
        ${lines}
        ${
          order.deliveryMinor
            ? `<tr><td style="padding:6px 0;color:#9B9B9B">Delivery</td><td align="right" style="padding:6px 0;color:#9B9B9B">${formatMoney(order.deliveryMinor, order.currency)}</td></tr>`
            : ""
        }
        <tr><td style="padding:10px 0;border-top:1px solid #1A1A1A;color:#FAFAFA;font-weight:700">Total paid</td><td align="right" style="padding:10px 0;border-top:1px solid #1A1A1A;color:#FAFAFA;font-weight:700">${formatMoney(order.totalMinor, order.currency)}</td></tr>
      </table>
    </td></tr>
    <tr><td style="padding-top:24px"><a href="${siteUrl}/o/${order.id}" style="color:#9B9B9B;font-size:13px">View this order online</a></td></tr>
    <tr><td style="padding-top:14px;font-size:13px;color:#9B9B9B">Something wrong? Email contact@ipheclan.com and quote ${esc(order.number)}.</td></tr>
    <tr><td style="padding-top:32px;font-family:monospace;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#6B6B6B">ipheclan.com</td></tr>
  </table></td></tr></table></body></html>`;

  const text = [
    event ? `You're in: ${event.title}` : `Order ${order.number} confirmed`,
    when,
    where,
    "",
    ...order.tickets.map((t) => `Ticket ${formatTicketCode(t.code)}: ${siteUrl}/t/${t.code}`),
    "",
    `Total paid: ${formatMoney(order.totalMinor, order.currency)}`,
    `Order: ${siteUrl}/o/${order.id}`,
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");

  return { to: order.customer.email, subject, html, text };
}

/**
 * Sends through Resend when RESEND_API_KEY and EMAIL_FROM are set. Without
 * them it logs the message instead, so local development needs no account.
 */
export async function sendOrderEmail(
  order: OrderDetail,
  event: EventRecord | null,
  siteUrl: string
): Promise<"sent" | "logged"> {
  const message = buildOrderEmail(order, event, siteUrl);
  const env = resendEnv();
  if (!env) {
    console.log(`[commerce] email not sent (no RESEND_API_KEY). Would send:\n  to: ${message.to}\n  subject: ${message.subject}\n${message.text.replace(/^/gm, "  ")}`);
    return "logged";
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    cache: "no-store",
    headers: {
      authorization: `Bearer ${env.apiKey}`,
      "content-type": "application/json",
      // Resend drops a repeat send carrying the same key for 24 hours.
      "idempotency-key": `order-paid-${order.id}`,
    },
    body: JSON.stringify({
      from: env.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
  return "sent";
}

/** The one message a waiting person gets when the item they asked about is in. */
export function buildRestockEmail(
  item: { name: string; isTicket: boolean; url: string; priceLabel: string },
  first: string
) {
  const hi = first ? `${first}, you` : "You";
  const subject = item.isTicket ? `Spots are open: ${item.name}` : `${item.name} is in`;
  const lead = item.isTicket
    ? `${hi} asked to hear if spots opened for <strong style="color:#FAFAFA">${esc(item.name)}</strong>. They have.`
    : `${hi} asked to hear when the <strong style="color:#FAFAFA">${esc(item.name)}</strong> came in. It&rsquo;s on the shelf now.`;
  const note = "Being on the list does not hold one for you. It goes to whoever checks out first.";
  const html = `<!doctype html><html><body style="margin:0;background:#0A0A0A;color:#FAFAFA;font-family:Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0A0A0A"><tr><td align="center" style="padding:40px 20px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="font-family:monospace;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#6B6B6B">Iphe Clan</td></tr>
    <tr><td style="padding:24px 0 8px;font-size:34px;font-weight:800;text-transform:uppercase;line-height:1">${item.isTicket ? "Spots are open." : "It&rsquo;s in."}</td></tr>
    <tr><td style="padding:0 0 24px;color:#9B9B9B;font-size:16px;line-height:1.5">${lead}${item.priceLabel ? `<br>${esc(item.priceLabel)}` : ""}</td></tr>
    <tr><td style="padding:0 0 24px"><a href="${item.url}" style="display:inline-block;background:#EAFE07;color:#0A0A0A;font-family:monospace;font-size:12px;letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:16px 28px;border-radius:999px">${item.isTicket ? "Get your ticket" : "Get yours"}</a></td></tr>
    <tr><td style="color:#9B9B9B;font-size:13px;line-height:1.5">${note}</td></tr>
    <tr><td style="padding-top:14px;font-size:13px;color:#9B9B9B">You asked for this one message. We won&rsquo;t email you about it again.</td></tr>
    <tr><td style="padding-top:32px;font-family:monospace;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#6B6B6B">ipheclan.com</td></tr>
  </table></td></tr></table></body></html>`;
  const text = [
    item.isTicket ? `Spots are open: ${item.name}` : `${item.name} is in.`,
    "",
    item.isTicket
      ? `${hi} asked to hear if spots opened. They have.`
      : `${hi} asked to hear when this came in. It's on the shelf now.`,
    item.priceLabel,
    "",
    item.url,
    "",
    note,
    "You asked for this one message. We won't email you about it again.",
  ]
    .filter((l) => l !== undefined)
    .join("\n");
  return { subject, html, text };
}

export type RestockSend = { sent: string[]; mode: "sent" | "logged"; stopped: string | null };

/**
 * Tells the waiting people, one email each (nobody sees anyone else's address).
 * Returns exactly who was reached, so only those are marked as told. Stops at
 * the first refusal: on Resend's free plan that is the 100-a-day cap, and the
 * rest can be sent the next day.
 */
export async function sendRestockEmails(
  item: { id: string; name: string; isTicket: boolean; url: string; priceLabel: string },
  people: { email: string; name: string }[]
): Promise<RestockSend> {
  const env = resendEnv();
  if (!env) {
    console.log(`[commerce] restock email not sent (no RESEND_API_KEY). Would tell ${people.length}: ${item.name}`);
    return { sent: [], mode: "logged", stopped: null };
  }
  const sent: string[] = [];
  const day = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < people.length; i += 50) {
    const chunk = people.slice(i, i + 50);
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${env.apiKey}`,
        "content-type": "application/json",
        "idempotency-key": `restock-${item.id}-${day}-${chunk[0].email}-${chunk.length}`,
      },
      body: JSON.stringify(
        chunk.map((p) => {
          const m = buildRestockEmail(item, p.name.split(/\s+/)[0] ?? "");
          return { from: env.from, to: [p.email], subject: m.subject, html: m.html, text: m.text };
        })
      ),
    });
    if (!res.ok) {
      const body = await res.text();
      const stopped =
        res.status === 429
          ? "Today's email limit is used up. Send the rest tomorrow."
          : `The email service refused (${res.status}). Nobody else was emailed.`;
      console.error(`[commerce] restock email: Resend answered ${res.status}: ${body}`);
      return { sent, mode: "sent", stopped };
    }
    sent.push(...chunk.map((p) => p.email));
  }
  return { sent, mode: "sent", stopped: null };
}
