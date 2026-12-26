import QRCode from "qrcode";
import { mapsUrl } from "./calendar";
import { formatTicketCode, isGuestOrderNumber } from "./codes";
import { resendEnv } from "./env";
import { formatEventDate, formatEventTime, formatMoney } from "./format";
import type { EventRecord, OrderDetail } from "./types";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/* ------------------------------------------------------------------ *
 * Email rules, learned the hard way by everyone who sends email:
 *  - Tables and inline styles only. Gmail strips most of <head>; Outlook on
 *    Windows lays out with Word. Anything in <style> is a bonus, never needed.
 *  - No picture is needed to use the ticket. The QR travels inside the email
 *    (a cid: attachment), so it shows with images blocked and with no signal
 *    at the door once the email has been opened once.
 *  - System fonts, plus the site's display face where the mail app can load
 *    it (Apple Mail, iOS Mail). Everything else falls back to Impact / bold.
 *  - Already dark. `color-scheme: dark` tells mail apps not to recolour it.
 *  - Under 102 KB of HTML, or Gmail clips the message.
 * ------------------------------------------------------------------ */

const C = { bg: "#0A0A0A", card: "#131313", line: "#262626", fg: "#FAFAFA", muted: "#A3A3A3", dim: "#737373", accent: "#EAFE07", ink: "#0A0A0A" };
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Courier New',monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY = "'Iphe Display',Impact,'Haettenschweiler','Arial Narrow Bold','Helvetica Neue',Arial,sans-serif";
const label = `font-family:${MONO};font-size:11px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:${C.dim}`;

/** A full-width button that survives Outlook: the cell is the button. */
const button = (href: string, text: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${C.accent}" style="background:${C.accent};border-radius:999px"><a href="${href}" style="display:block;padding:17px 24px;font-family:${MONO};font-size:13px;line-height:18px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.ink};text-decoration:none">${text} &rarr;</a></td></tr></table>`;

/** The frame every email shares: preheader, masthead, body rows, footer. */
function shell(o: { siteUrl: string; title: string; preheader: string; tag: string; rows: string }) {
  const site = o.siteUrl.replace(/^https?:\/\//, "");
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(o.title)}</title>
<!--[if !mso]><!-->
<style>
@font-face{font-family:'Iphe Display';src:url('${o.siteUrl}/fonts/anton.woff2') format('woff2');font-weight:100 900;font-style:normal;font-display:swap}
:root{color-scheme:dark;supported-color-schemes:dark}
body{margin:0!important;padding:0!important;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
a{color:inherit}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important;font:inherit!important}
@media (max-width:480px){.px{padding-left:20px!important;padding-right:20px!important}.hero{font-size:54px!important;line-height:50px!important}.cardpad{padding-left:20px!important;padding-right:20px!important}}
@media (max-width:340px){.hero{font-size:44px!important;line-height:42px!important}}
</style>
<!--<![endif]-->
</head>
<body class="body" bgcolor="${C.bg}" style="margin:0;padding:0;background:${C.bg};color:${C.fg}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${C.bg}">${esc(o.preheader)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg}"><tr><td align="center" class="px" style="padding:36px 24px 44px">
<!--[if mso]><table role="presentation" width="520" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
  <tr><td style="padding:0 0 22px;border-bottom:1px solid ${C.line}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="font-family:${DISPLAY};font-size:26px;line-height:26px;font-weight:800;letter-spacing:0.5px;text-transform:uppercase;color:${C.fg}"><a href="${o.siteUrl}" style="color:${C.fg};text-decoration:none">Iphe</a></td>
      <td align="right" style="${label}">${o.tag}</td>
    </tr></table>
  </td></tr>
${o.rows}
  <tr><td style="padding:36px 0 0;border-top:1px solid ${C.line}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="${label}"><a href="${o.siteUrl}" style="color:${C.muted};text-decoration:none">${esc(site)}</a></td>
      <td align="right" style="${label}">Built by <a href="https://www.greyform.org/" style="color:${C.muted};text-decoration:underline">Greyform</a></td>
    </tr></table>
  </td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
}

/** How the QR picture reaches the reader: inside the email, or from the site. */
export type QrSource = "attached" | "linked";
export const qrContentId = (code: string) => `qr-${code.toLowerCase()}`;

/** Builds the confirmation email for a paid order. Pure: easy to preview. */
export function buildOrderEmail(
  order: OrderDetail,
  event: EventRecord | null,
  siteUrl: string,
  opts: { qr?: QrSource; feeNote?: string | null; sample?: boolean; gmailTrial?: boolean } = {}
) {
  const first = order.customer.name.trim().split(/\s+/)[0] || "there";
  const subject = `${opts.sample ? (opts.gmailTrial ? "Sample B (Gmail dark trial): " : "Sample: ") : ""}${event ? `Your ticket: ${event.title}` : `Order ${order.number} confirmed`}`;
  const date = event?.startsAt ? formatEventDate(event.startsAt, event.timezone) : "";
  const time = event?.startsAt ? formatEventTime(event.startsAt, event.timezone) : "";
  const where = event ? [event.venue, event.address, event.city].filter(Boolean).join(", ") : "";
  const maps = event ? mapsUrl(event) : null;
  const many = order.tickets.length > 1;
  // Given by the organiser: no prices anywhere in the email.
  const guest = isGuestOrderNumber(order.number) && order.totalMinor === 0;
  const fact = (k: string, v: string) =>
    `<tr><td width="64" valign="top" style="padding:7px 0;${label}">${k}</td><td valign="top" style="padding:5px 0;font-family:${SANS};font-size:15px;line-height:22px;color:${C.fg}">${v}</td></tr>`;

  const tickets = order.tickets
    .map((t, n) => {
      const url = `${siteUrl}/t/${t.code}`;
      const src = opts.qr === "attached" ? `cid:${qrContentId(t.code)}` : `${url}/qr`;
      return `
  <tr><td style="padding:${n === 0 ? 28 : 16}px 0 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line}">
      <tr><td class="cardpad" style="padding:22px 28px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="${label};color:${C.accent}">Admit one</td>
          <td align="right" style="${label}">${many ? `Ticket ${n + 1} of ${order.tickets.length}` : esc(order.number)}</td>
        </tr></table>
      </td></tr>
      ${
        event
          ? `<tr><td class="cardpad" style="padding:14px 28px 4px;font-family:${DISPLAY};font-size:30px;line-height:32px;font-weight:800;text-transform:uppercase;color:${C.fg}">${esc(event.title)}</td></tr>
      <tr><td class="cardpad" style="padding:8px 28px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          ${date ? fact("When", `${esc(date)}<br><span style="color:${C.muted}">${esc(time)}</span>`) : ""}
          ${where ? fact("Where", esc(where)) : ""}
          ${fact("Name", esc(t.holderName || order.customer.name))}
        </table>
      </td></tr>`
          : ""
      }
      <tr><td style="padding:0 0 0;font-size:0;line-height:0;border-top:2px dashed ${C.line}">&nbsp;</td></tr>
      <tr><td align="center" class="cardpad" style="padding:28px 28px 8px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#FAFAFA" style="background:#FAFAFA;padding:12px">
          <a href="${url}" style="text-decoration:none"><img src="${src}" width="196" height="196" alt="QR code for ticket ${formatTicketCode(t.code)}. If you cannot see it, open your ticket with the button below." style="display:block;width:196px;height:196px;border:0;outline:none;font-family:${MONO};font-size:12px;line-height:16px;color:${C.ink}"></a>
        </td></tr></table>
      </td></tr>
      <tr><td align="center" class="cardpad" style="padding:10px 28px 22px;font-family:${MONO};font-size:17px;line-height:22px;font-weight:700;letter-spacing:4px;color:${C.fg}">${formatTicketCode(t.code)}</td></tr>
      <tr><td class="cardpad" style="padding:0 28px 28px">${button(url, "Open your ticket")}</td></tr>
    </table>
  </td></tr>`;
    })
    .join("");

  const firstCode = order.tickets[0]?.code;
  const door = order.tickets.length
    ? `
  <tr><td style="padding:30px 0 0;${label}">At the door</td></tr>
  <tr><td style="padding:10px 0 0;font-family:${SANS};font-size:15px;line-height:23px;color:${C.muted}">
    The QR code is the ticket. Show it at the door, with your screen brightness up. It works once. Do not post it: anyone with it can get in as you.
  </td></tr>
  ${
    event?.startsAt && firstCode
      ? `<tr><td style="padding:14px 0 0;font-family:${MONO};font-size:12px;line-height:18px;letter-spacing:2px;text-transform:uppercase"><a href="${siteUrl}/t/${firstCode}/calendar" style="color:${C.fg};text-decoration:underline">Add to calendar</a>${maps ? ` &nbsp;&middot;&nbsp; <a href="${esc(maps)}" style="color:${C.fg};text-decoration:underline">Directions</a>` : ""}</td></tr>`
      : ""
  }`
    : "";

  const money = (label2: string, value: string, strong = false) =>
    `<tr><td style="padding:${strong ? 12 : 6}px 0;${strong ? `border-top:1px solid ${C.line};` : ""}font-family:${SANS};font-size:15px;line-height:22px;color:${strong ? C.fg : C.muted};${strong ? "font-weight:700" : ""}">${label2}</td><td align="right" style="padding:${strong ? 12 : 6}px 0;${strong ? `border-top:1px solid ${C.line};` : ""}font-family:${SANS};font-size:15px;line-height:22px;color:${C.fg};${strong ? "font-weight:700;" : ""}white-space:nowrap">${value}</td></tr>`;

  const lines = order.items
    .map((i) =>
      money(
        `${i.quantity} &times; ${esc(i.name)}${i.variantName ? ` (${esc(i.variantName)})` : ""}`,
        formatMoney(i.unitPriceMinor * i.quantity, order.currency)
      )
    )
    .join("");

  const rows = `
  ${opts.sample ? `<tr><td style="padding:18px 0 0;font-family:${MONO};font-size:12px;line-height:18px;letter-spacing:1px;text-transform:uppercase;color:${C.accent}">Sample only. This is what buyers receive. The code below opens nothing.</td></tr>` : ""}
  <tr><td class="hero" style="padding:34px 0 0;font-family:${DISPLAY};font-size:68px;line-height:62px;font-weight:800;text-transform:uppercase;color:${C.fg}">${event ? "You&rsquo;re in." : "Order confirmed."}</td></tr>
  <tr><td style="padding:16px 0 0;font-family:${SANS};font-size:17px;line-height:26px;color:${C.muted}">
    ${esc(first)}, ${
      event
        ? `${many ? "these are your tickets" : "this is your ticket"} for <strong style="color:${C.fg};font-weight:600">${esc(event.title)}</strong>. Keep this email.`
        : "thank you. Here is what you ordered."
    }
  </td></tr>
  ${tickets}
  ${door}
  ${
    guest
      ? `<tr><td style="padding:34px 0 8px;${label}">Guest ticket &middot; ${esc(order.number)}</td></tr>
  <tr><td style="font-family:${SANS};font-size:15px;line-height:23px;color:${C.muted}">${many ? "These are guest tickets" : "This is a guest ticket"} from Iphe Clan. There is nothing to pay.</td></tr>`
      : `<tr><td style="padding:34px 0 8px;${label}">Receipt &middot; ${esc(order.number)}</td></tr>
  <tr><td>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      ${lines}
      ${order.deliveryMinor ? money("Delivery", formatMoney(order.deliveryMinor, order.currency)) : ""}
      ${money("Total", formatMoney(order.totalMinor, order.currency), true)}
    </table>
  </td></tr>`
  }
  ${opts.feeNote ? `<tr><td style="padding:2px 0 0;font-family:${SANS};font-size:13px;line-height:20px;color:${C.dim}">${esc(opts.feeNote)}</td></tr>` : ""}
  <tr><td style="padding:22px 0 36px;font-family:${SANS};font-size:14px;line-height:22px;color:${C.muted}">
    <a href="${siteUrl}/o/${order.id}" style="color:${C.fg};text-decoration:underline">View this order online</a><br>
    Something wrong? Email <a href="mailto:contact@ipheclan.com?subject=${encodeURIComponent(`Order ${order.number}`)}" style="color:${C.fg};text-decoration:underline">contact@ipheclan.com</a> and quote ${esc(order.number)}.
  </td></tr>`;

  const html = shell({
    siteUrl,
    title: subject,
    preheader: event
      ? `Your QR code is inside. ${[date, time].filter(Boolean).join(", ")}${event.venue ? ` at ${event.venue}` : ""}.`
      : `Order ${order.number} is confirmed.`,
    tag: event ? "Ticket" : "Order",
    rows,
  });

  const text = [
    event ? `YOU'RE IN: ${event.title}` : `Order ${order.number} confirmed`,
    "",
    [date, time].filter(Boolean).join(", "),
    where,
    maps ? `Directions: ${maps}` : "",
    "",
    ...order.tickets.map((t) => `Ticket ${formatTicketCode(t.code)}: ${siteUrl}/t/${t.code}`),
    order.tickets.length ? "" : null,
    order.tickets.length
      ? "The QR code is the ticket. Show it at the door. It works once. Do not post it: anyone with it can get in as you."
      : null,
    "",
    ...(guest
      ? [`${many ? "These are guest tickets" : "This is a guest ticket"} from Iphe Clan. There is nothing to pay.`]
      : [
          ...order.items.map(
            (i) => `${i.quantity} x ${i.name}${i.variantName ? ` (${i.variantName})` : ""}: ${formatMoney(i.unitPriceMinor * i.quantity, order.currency)}`
          ),
          `Total: ${formatMoney(order.totalMinor, order.currency)}`,
        ]),
    opts.feeNote ?? null,
    "",
    `Order: ${siteUrl}/o/${order.id}`,
    `Something wrong? Email contact@ipheclan.com and quote ${order.number}.`,
  ]
    .filter((l): l is string => l !== null)
    .filter((l, n, a) => l !== "" || a[n - 1] !== "")
    .join("\n");

  return { to: order.customer.email, subject, html: opts.gmailTrial ? gmailDarkProof(html) : html, text };
}

/**
 * TRIAL, not used for real buyers yet. The Gmail app in dark mode repaints a
 * dark email as a light one. This applies the known counter-measures:
 *  - backgrounds are also set as a one-colour gradient, which Gmail leaves
 *    alone (it only rewrites plain background colours);
 *  - each block of text sits in two wrappers whose blend modes cancel out
 *    Gmail's recolouring, so light text stays light on the dark background.
 * The rules only match inside Gmail (`u + .body`), so every other mail app
 * ignores them. It cannot be checked outside the real Gmail app: send a
 * sample from the admin and look. Until that looks right, buyers get the
 * plain version.
 */
export function gmailDarkProof(html: string): string {
  const keep = (hex: string) => `background:${hex};background-image:linear-gradient(${hex},${hex})`;
  let out = html;
  for (const hex of [C.bg, C.card, "#FAFAFA"]) out = out.split(`background:${hex}`).join(keep(hex));
  // Accent-coloured labels would come out the wrong hue, so in Gmail they go white.
  out = out.replace(/<td((?:(?!>)[\s\S])*color:#EAFE07[^>]*)>/g, (m, attrs: string) =>
    /class="/.test(attrs) ? `<td${attrs.replace('class="', 'class="gw ')}>` : `<td class="gw"${attrs}>`
  );
  // Leaf cells that hold words: no nested table, no picture, not the button.
  out = out.replace(/<td((?:(?!>)[\s\S])*)>((?:(?!<td|<table|<\/td>|<img)[\s\S])*)<\/td>/g, (m, attrs: string, inner: string) => {
    const words = inner.replace(/<[^>]+>|&nbsp;|\s/g, "");
    if (!words || /bgcolor="#EAFE07"/i.test(attrs)) return m;
    return `<td${attrs}><div class="gs"><div class="gd">${inner}</div></div></td>`;
  });
  return out.replace(
    "</style>",
    "u + .body .gs{background:#000;mix-blend-mode:screen}\nu + .body .gd{background:#000;mix-blend-mode:difference}\nu + .body .gw,u + .body .gw a{color:#fff!important}\n</style>"
  );
}

/** One PNG per ticket, to travel inside the email. Empty if drawing fails. */
async function qrAttachments(order: OrderDetail, siteUrl: string) {
  try {
    return await Promise.all(
      order.tickets.map(async (t) => ({
        filename: `ticket-${formatTicketCode(t.code)}.png`,
        content: (
          await QRCode.toBuffer(`${siteUrl}/t/${t.code}`, {
            errorCorrectionLevel: "M",
            margin: 1,
            width: 392,
            color: { dark: "#0A0A0A", light: "#FAFAFA" },
          })
        ).toString("base64"),
        content_id: qrContentId(t.code),
      }))
    );
  } catch {
    return [];
  }
}

/**
 * Sends the confirmation. With RESEND_API_KEY and EMAIL_FROM set it goes
 * through Resend; without them it logs the message instead, so local
 * development needs no account.
 */
export async function sendOrderEmail(
  order: OrderDetail,
  event: EventRecord | null,
  siteUrl: string,
  opts: { feeNote?: string | null; sample?: boolean; gmailTrial?: boolean } = {}
): Promise<"sent" | "logged"> {
  const env = resendEnv();
  if (!env) {
    const message = buildOrderEmail(order, event, siteUrl, { qr: "linked", ...opts });
    console.log(`[commerce] email not sent (no RESEND_API_KEY). Would send:\n  to: ${message.to}\n  subject: ${message.subject}\n${message.text.replace(/^/gm, "  ")}`);
    return "logged";
  }
  const attachments = await qrAttachments(order, siteUrl);
  const attached = attachments.length === order.tickets.length && attachments.length > 0;
  const message = buildOrderEmail(order, event, siteUrl, { qr: attached ? "attached" : "linked", ...opts });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${env.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.from,
      to: [message.to],
      reply_to: "contact@ipheclan.com",
      subject: message.subject,
      html: message.html,
      text: message.text,
      ...(attached ? { attachments } : {}),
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
  const html = shell({
    siteUrl: new URL(item.url).origin,
    title: subject,
    preheader: item.isTicket ? "A spot opened. First to check out gets it." : "It is on the shelf now. First to check out gets it.",
    tag: item.isTicket ? "Waitlist" : "Shop",
    rows: `
  <tr><td class="hero" style="padding:34px 0 0;font-family:${DISPLAY};font-size:68px;line-height:62px;font-weight:800;text-transform:uppercase;color:${C.fg}">${item.isTicket ? "Spots are open." : "It&rsquo;s in."}</td></tr>
  <tr><td style="padding:16px 0 0;font-family:${SANS};font-size:17px;line-height:26px;color:${C.muted}">${lead}${item.priceLabel ? `<br>${esc(item.priceLabel)}` : ""}</td></tr>
  <tr><td style="padding:26px 0 0">${button(item.url, item.isTicket ? "Get your ticket" : "Get yours")}</td></tr>
  <tr><td style="padding:22px 0 0;font-family:${SANS};font-size:14px;line-height:22px;color:${C.muted}">${note}</td></tr>
  <tr><td style="padding:10px 0 36px;font-family:${SANS};font-size:14px;line-height:22px;color:${C.dim}">You asked for this one message. We won&rsquo;t email you about it again.</td></tr>`,
  });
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

/**
 * The note that goes to everyone who was scanned in, after the event. The
 * words are typed by the admin at send time: nothing here speaks for the
 * client. Plain text in, escaped, line breaks kept.
 */
export function buildThanksEmail(event: EventRecord, first: string, message: string, siteUrl: string) {
  const subject = `Thank you: ${event.title}`;
  const paragraphs = message
    .trim()
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const html = shell({
    siteUrl,
    title: subject,
    preheader: paragraphs[0]?.slice(0, 110) ?? "Thank you for coming.",
    tag: "Thank you",
    rows: `
  <tr><td class="hero" style="padding:34px 0 0;font-family:${DISPLAY};font-size:68px;line-height:62px;font-weight:800;text-transform:uppercase;color:${C.fg}">Thank you${first ? `, ${esc(first)}` : ""}.</td></tr>
  ${paragraphs
    .map(
      (p, n) =>
        `<tr><td style="padding:${n === 0 ? 20 : 14}px 0 0;font-family:${SANS};font-size:17px;line-height:27px;color:${n === 0 ? C.fg : C.muted}">${esc(p).replace(/\n/g, "<br>")}</td></tr>`
    )
    .join("")}
  <tr><td style="padding:26px 0 36px;${label}">${esc(event.title)}</td></tr>`,
  });
  const text = [`Thank you${first ? `, ${first}` : ""}.`, "", ...paragraphs.flatMap((p) => [p, ""]), event.title].join("\n");
  return { subject, html, text };
}

/** One thank-you each, 50 per call. Same rules as the restock emails. */
export async function sendThanksEmails(
  event: EventRecord,
  people: { email: string; name: string }[],
  message: string,
  siteUrl: string
): Promise<RestockSend> {
  const env = resendEnv();
  if (!env) {
    console.log(`[commerce] thank-you email not sent (no RESEND_API_KEY). Would thank ${people.length}.`);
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
        // Pressing the button twice on the same day does not send twice.
        "idempotency-key": `thanks-${event.id}-${day}-${chunk[0].email}-${chunk.length}`,
      },
      body: JSON.stringify(
        chunk.map((p) => {
          const m = buildThanksEmail(event, p.name.trim().split(/\s+/)[0] ?? "", message, siteUrl);
          return { from: env.from, to: [p.email], reply_to: "contact@ipheclan.com", subject: m.subject, html: m.html, text: m.text };
        })
      ),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`[commerce] thank-you email: Resend answered ${res.status}: ${body}`);
      return {
        sent,
        mode: "sent",
        stopped:
          res.status === 429
            ? "Today's email limit is used up. Send the rest tomorrow."
            : `The email service refused (${res.status}). Nobody else was emailed.`,
      };
    }
    sent.push(...chunk.map((p) => p.email));
  }
  return { sent, mode: "sent", stopped: null };
}
