import { afterEach, describe, expect, it, vi } from "vitest";
import { reportError, safe } from "@/lib/commerce/alerts";
import { SCHEMA_VERSION } from "@/lib/commerce/repo/types";
import { BACKENDS } from "./harness";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("alerts", () => {
  it("posts once per failure per minute, and stays silent with no webhook", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    reportError("test a", new Error("boom"));
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv("ALERT_WEBHOOK_URL", "https://hooks.example.test/x");
    reportError("test b", new Error("boom"));
    reportError("test b", new Error("boom again"));
    reportError("test c", "plain text");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.content).toContain("test b");
    expect(body.text).toBe(body.content);
  });

  it("a failing alert channel never breaks the caller", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("ALERT_WEBHOOK_URL", "https://hooks.example.test/y");
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("down");
    }));
    expect(() => reportError("test d", new Error("x"))).not.toThrow();
    expect(await safe("test e", Promise.reject(new Error("nope")), ["fallback"])).toEqual(["fallback"]);
    expect(await safe("test f", Promise.resolve(7), 0)).toBe(7);
  });
});

describe.each(BACKENDS)("schema version on $name", ({ make }) => {
  it("matches what the code expects", async () => {
    const repo = await make();
    expect(await repo.schemaVersion()).toBe(SCHEMA_VERSION);
  });
});
