import { afterEach, describe, expect, it, vi } from "vitest";
import { buildRestockEmail, sendRestockEmails } from "@/lib/commerce/email";

const item = { id: "p1", name: "Clan <Tee>", isTicket: false, url: "https://x.test/shop/clan-tee", priceLabel: "₦25,000" };
const people = Array.from({ length: 120 }, (_, i) => ({ email: `p${i}@example.com`, name: i === 0 ? "Ada Obi" : "" }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("restock email", () => {
  it("escapes the item name and works with or without a first name", () => {
    const named = buildRestockEmail(item, "Ada");
    expect(named.html).toContain("Clan &lt;Tee&gt;");
    expect(named.html).not.toContain("<Tee>");
    expect(named.text).toContain("Ada, you asked");
    expect(buildRestockEmail(item, "").text).toContain("You asked");
  });

  it("sends nothing and says so when email is not connected", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendRestockEmails(item, people)).toEqual({ sent: [], mode: "logged", stopped: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends one email per person and reports only those reached when the daily cap hits", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Iphe <contact@ipheclan.com>");
    const bodies: { to: string[] }[][] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        bodies.push(JSON.parse(init.body));
        return bodies.length <= 2 ? new Response("{}", { status: 200 }) : new Response("quota", { status: 429 });
      })
    );
    const out = await sendRestockEmails(item, people);
    expect(out.sent).toHaveLength(100);
    expect(out.stopped).toMatch(/tomorrow/);
    expect(bodies[0]).toHaveLength(50);
    expect(bodies.flat().every((m) => m.to.length === 1)).toBe(true);
  });
});
