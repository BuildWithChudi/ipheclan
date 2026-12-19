import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }), headers: () => ({ get: () => null }) }));

import { convertUp, currencyForCountry } from "@/lib/commerce/currency";

describe("display currency", () => {
  it("guesses a currency from the visitor's country and falls back to naira", () => {
    expect(currencyForCountry("GB")).toBe("GBP");
    expect(currencyForCountry("us")).toBe("USD");
    expect(currencyForCountry("DE")).toBe("EUR");
    expect(currencyForCountry("NG")).toBe("NGN");
    expect(currencyForCountry("BR")).toBe("NGN");
    expect(currencyForCountry(null)).toBe("NGN");
  });

  it("always rounds a converted price up to a whole unit", () => {
    // 10,000 naira at 0.00051 = 5.1 -> 6
    expect(convertUp(1_000_000, 0.00051)).toBe(6);
    // an exact whole number stays put
    expect(convertUp(1_000_000, 0.0005)).toBe(5);
    // tiny amounts never show as zero
    expect(convertUp(250_000, 0.0001)).toBe(1);
  });
});
