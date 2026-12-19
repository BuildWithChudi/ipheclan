import { cookies, headers } from "next/headers";

// Display currencies. Everything is still charged in the product's own
// currency (naira): these only change what the price tags show.
export const CURRENCIES = ["NGN", "GBP", "USD", "EUR", "CAD", "GHS"] as const;
export type DisplayCurrency = (typeof CURRENCIES)[number];
export const CURRENCY_COOKIE = "iphe_ccy";

const EURO = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");

/** A visitor's likely currency from their country. Unknown places see naira. */
export function currencyForCountry(country: string | null | undefined): DisplayCurrency {
  const c = (country ?? "").toUpperCase();
  if (c === "GB" || c === "IM" || c === "JE" || c === "GG") return "GBP";
  if (c === "US") return "USD";
  if (c === "CA") return "CAD";
  if (c === "GH") return "GHS";
  if (EURO.includes(c)) return "EUR";
  return "NGN";
}

const isDisplay = (v: string | undefined): v is DisplayCurrency =>
  !!v && (CURRENCIES as readonly string[]).includes(v);

// Free, keyless, open data, served as static files from two CDNs.
const SOURCES = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/ngn.json",
  "https://latest.currency-api.pages.dev/v1/currencies/ngn.json",
];

export type Rates = Partial<Record<DisplayCurrency, number>>;

/**
 * How much one naira is worth in each display currency. Refreshed twice a day.
 * Returns null if both sources fail, and then every price simply stays in
 * naira: a wrong number is worse than no conversion.
 */
export async function getRates(): Promise<Rates | null> {
  // Local testing only: DEV_RATES='{"GBP":0.0005}' skips the network.
  if (process.env.NODE_ENV !== "production" && process.env.DEV_RATES) {
    try {
      return JSON.parse(process.env.DEV_RATES) as Rates;
    } catch {
      return null;
    }
  }
  for (const url of SOURCES) {
    try {
      const res = await fetch(url, { next: { revalidate: 43_200 }, signal: AbortSignal.timeout(2500) });
      if (!res.ok) continue;
      const table = ((await res.json()) as { ngn?: Record<string, number> }).ngn;
      if (!table) continue;
      const rates: Rates = {};
      for (const code of CURRENCIES) {
        const rate = table[code.toLowerCase()];
        if (code !== "NGN" && typeof rate === "number" && rate > 0) rates[code] = rate;
      }
      if (Object.keys(rates).length > 0) return rates;
    } catch {
      // try the next source
    }
  }
  return null;
}

export type CurrencyState = { currency: DisplayCurrency; rates: Rates | null; chosen: boolean };

/**
 * What to show this visitor: their own choice if they made one (cookie),
 * otherwise a guess from the country the request came from (a header Vercel
 * adds; absent locally, where it falls back to naira).
 */
export async function getCurrencyState(): Promise<CurrencyState> {
  const saved = cookies().get(CURRENCY_COOKIE)?.value;
  const rates = await getRates();
  const guess = currencyForCountry(headers().get("x-vercel-ip-country"));
  const want = isDisplay(saved) ? saved : guess;
  const usable = want === "NGN" || (rates && rates[want]) ? want : "NGN";
  return { currency: usable, rates, chosen: isDisplay(saved) };
}

/** Rounds a converted price UP to a whole unit: never shows less than is charged. */
export const convertUp = (amountMinor: number, rate: number) => Math.ceil((amountMinor / 100) * rate - 1e-9);
