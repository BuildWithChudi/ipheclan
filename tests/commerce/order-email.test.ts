import { afterEach, describe, expect, it, vi } from "vitest";
import { buildOrderEmail, qrContentId, sendOrderEmail } from "@/lib/commerce/email";
import { publicLeft, SHOW_SPOTS } from "@/lib/commerce/display";
import { calendarIcs } from "@/lib/commerce/calendar";
import type { EventRecord, OrderDetail } from "@/lib/commerce/types";

const site = "https://ipheclan.test";
const event = {
  id: "e1", slug: "lagos-meet-and-greet", title: "Meet & Greet <Lagos>", summary: "", description: "",
  startsAt: "2026-12-27T12:00:00.000Z", timezone: "Africa/Lagos", venue: "Severe Nature Store",
  address: "2 Alexander Ave, Ikoyi", city: "Lagos", country: "NG", status: "published", clientTodo: null, createdAt: "",
} as EventRecord;
const order = (n = 1) =>
  ({
    id: "o1", number: "IPH-TEST01", status: "paid", currency: "NGN", totalMinor: 1_000_000 * n, deliveryMinor: 0, eventId: "e1",
    customer: { name: "Ada <b>Obi</b>", email: "ada@example.com" },
    items: [{ quantity: n, name: "Meet & Greet ticket", variantName: null, unitPriceMinor: 1_000_000 }],
    tickets: Array.from({ length: n }, (_, i) => ({ id: `t${i}`, code: `K7M2QX9${i}`, holderName: "Ada Obi" })),
  }) as unknown as OrderDetail;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("ticket email", () => {
  it("escapes what people typed and never carries a script or a remote stylesheet", () => {
    const m = buildOrderEmail(order(), event, site);
    expect(m.html).toContain("Meet &amp; Greet &lt;Lagos&gt;");
    expect(m.html).not.toContain("<b>Obi</b>");
    expect(m.html).not.toMatch(/<script|<link /i);
    expect(m.subject).toBe("Your ticket: Meet & Greet <Lagos>");
  });

  it("stays far under the size where Gmail clips a message, even with four tickets", () => {
    expect(Buffer.byteLength(buildOrderEmail(order(4), event, site, { qr: "attached" }).html)).toBeLessThan(60_000);
  });

  it("is usable with pictures blocked: code, ticket link, date and place are all text", () => {
    const m = buildOrderEmail(order(), event, site, { qr: "attached" });
    for (const s of ["K7M2-QX90", `${site}/t/K7M2QX90`, "Sunday, 27 December 2026", "Severe Nature Store"]) {
      expect(m.html).toContain(s);
      expect(m.text).toContain(s);
    }
    expect(m.html).toMatch(/<img[^>]+alt="QR code for ticket K7M2-QX90/);
  });

  it("points each QR at the picture inside the email when attached, at the site when not", () => {
    expect(buildOrderEmail(order(2), event, site, { qr: "attached" }).html).toContain(`src="cid:${qrContentId("K7M2QX91")}"`);
    expect(buildOrderEmail(order(), event, site).html).toContain(`src="${site}/t/K7M2QX90/qr"`);
  });

  it("says nothing about a fee unless told to, and keeps the calendar link on the site", () => {
    const plain = buildOrderEmail(order(), event, site);
    expect(plain.html).not.toContain("processing fee");
    expect(plain.html).toContain(`${site}/t/K7M2QX90/calendar`);
    expect(plain.html).not.toContain("data:text/calendar");
    expect(buildOrderEmail(order(), event, site, { feeNote: "Fee note here." }).text).toContain("Fee note here.");
  });

  it("sends one QR picture per ticket inside the email, each matching its cid", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Iphe Clan <contact@ipheclan.com>");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendOrderEmail(order(2), event, site)).toBe("sent");
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.to).toEqual(["ada@example.com"]);
    expect(body.attachments).toHaveLength(2);
    for (const a of body.attachments) {
      expect(body.html).toContain(`cid:${a.content_id}`);
      // PNG signature, base64
      expect(a.content.startsWith("iVBORw0KGgo")).toBe(true);
    }
  });

  it("throws when Resend refuses, so the failure is reported and not swallowed", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Iphe Clan <contact@ipheclan.com>");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 422 })));
    await expect(sendOrderEmail(order(), event, site)).rejects.toThrow(/422/);
  });
});

describe("calendar file", () => {
  it("is a valid single event with the ticket link", () => {
    const ics = calendarIcs(event, `${site}/t/K7M2QX90`)!;
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261227T120000Z");
    expect(ics).toContain(`URL:${site}/t/K7M2QX90`);
    expect(calendarIcs({ ...event, startsAt: null }, site)).toBeNull();
  });
});

describe("hidden ticket counts", () => {
  it("tells a browser only whether it can buy, never how many are left", () => {
    expect(SHOW_SPOTS).toBe(false);
    expect(publicLeft(50, 1)).toBe(1);
    expect(publicLeft(37, 1)).toBe(1);
    expect(publicLeft(3, 4)).toBe(3);
    expect(publicLeft(0, 1)).toBe(0);
    expect(publicLeft(-2, 1)).toBe(0);
  });
});

describe("theme wipe shapes", () => {
  it("gives every frame the same number of points, so the browser can tween them", async () => {
    const { wipeFrames } = await import("@/lib/theme-wipe");
    for (const mode of ["dark", "light"] as const) {
      const frames = wipeFrames(mode, 40, 860, 1440, 900);
      const counts = new Set(frames.map((f) => f.split(",").length));
      expect(counts.size).toBe(1);
      expect(frames.every((f) => f.startsWith("polygon(") && !f.includes("NaN"))).toBe(true);
    }
  });

  it("ends covering every corner of the window, wherever the button is", async () => {
    const { wipeFrames } = await import("@/lib/theme-wipe");
    for (const mode of ["dark", "light"] as const) {
      for (const [x, y, w, h] of [[40, 860, 1440, 900], [350, 30, 390, 800], [960, 540, 1920, 1080]]) {
        const last = wipeFrames(mode, x, y, w, h).at(-1)!;
        const pts = last.slice(8, -1).split(",").map((p) => p.trim().split(" ").map(parseFloat));
        const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
        // every point at least as far out as the farthest corner, with a ring of them
        expect(Math.min(...pts.map(([px, py]) => Math.hypot(px - x, py - y)))).toBeGreaterThan(far * 1.3);
      }
    }
  });
});

describe("sample email", () => {
  it("is labelled as a sample in the subject and the body", () => {
    const m = buildOrderEmail(order(), event, site, { sample: true });
    expect(m.subject.startsWith("Sample: ")).toBe(true);
    expect(m.html).toContain("Sample only.");
    expect(buildOrderEmail(order(), event, site).html).not.toContain("Sample only.");
  });
});

describe("Gmail dark-mode trial", () => {
  it("is off for real buyers and changes nothing they receive", () => {
    const plain = buildOrderEmail(order(), event, site, { qr: "attached" }).html;
    expect(plain).not.toContain("mix-blend-mode");
    expect(plain).not.toContain('class="gs"');
  });

  it("wraps the words, never the QR picture or the button, and keeps all the facts", async () => {
    const { gmailDarkProof } = await import("@/lib/commerce/email");
    const plain = buildOrderEmail(order(), event, site, { qr: "attached" });
    const trial = buildOrderEmail(order(), event, site, { qr: "attached", gmailTrial: true });
    expect(trial.html).toBe(gmailDarkProof(plain.html));
    expect(trial.html).toContain("u + .body .gs{background:#000;mix-blend-mode:screen}");
    // the picture and the button are not inside a blend wrapper
    expect(trial.html).not.toMatch(/class="gd">(?:(?!<\/td>)[\s\S])*<img/);
    expect(trial.html).not.toMatch(/bgcolor="#EAFE07"[^>]*><div class="gs"/);
    // same words in the same order once the wrappers are taken out
    const strip = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(strip(trial.html)).toBe(strip(plain.html));
    // every open wrapper is closed
    expect(trial.html.split('<div class="gs">').length).toBe(trial.html.split("</div></div></td>").length);
    expect(Buffer.byteLength(trial.html)).toBeLessThan(60_000);
  });
});

describe("thank-you email", () => {
  it("carries the owner's words, escaped, and nothing else", async () => {
    const { buildThanksEmail } = await import("@/lib/commerce/email");
    const m = buildThanksEmail(event, "Ada", "You made it <special>.\n\nSee you at the next one.", site);
    expect(m.subject).toBe("Thank you: Meet & Greet <Lagos>");
    expect(m.html).toContain("Thank you, Ada.");
    expect(m.html).toContain("You made it &lt;special&gt;.");
    expect(m.html).not.toContain("<special>");
    expect(m.text).toContain("See you at the next one.");
    expect(buildThanksEmail(event, "", "Thanks for coming.", site).html).toContain("Thank you.");
  });
});

describe("fee shown at checkout", () => {
  it("matches what Paystack charged on the real test payment", async () => {
    const { buyerFeeMinor } = await import("@/lib/commerce/display");
    // 21 Dec 2026: a NGN 10,000 ticket was charged NGN 10,253.81.
    expect(buyerFeeMinor(1_000_000, "NGN")).toBe(25_381);
    expect(buyerFeeMinor(200_000, "NGN")).toBe(3_046); // under 2,500: no flat 100
    expect(buyerFeeMinor(50_000_000, "NGN")).toBe(200_000); // capped at 2,000
    expect(buyerFeeMinor(1_000_000, "USD")).toBeNull();
    expect(buyerFeeMinor(0, "NGN")).toBeNull();
  });
});
