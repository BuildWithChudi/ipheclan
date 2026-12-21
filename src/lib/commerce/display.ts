/**
 * Whether the public sees how many tickets exist and how many are left.
 *
 * Off at the client's request (20 Dec 2026): buyers see "on sale" or "sold
 * out" and nothing in between. With it off, the count is kept out of the page
 * source and the availability API too, not just hidden on screen. The admin
 * always shows the real numbers.
 */
export const SHOW_SPOTS = false;

/**
 * What a browser may know about one ticket's stock. With counts hidden it
 * learns only whether it can buy, up to the per-order limit.
 */
export function publicLeft(stock: number, maxPerOrder: number): number {
  return SHOW_SPOTS ? stock : Math.max(0, Math.min(stock, maxPerOrder));
}

/**
 * Who pays Paystack's processing fee. This mirrors a switch in the Paystack
 * dashboard (Settings, Preferences: "who pays the transaction fees"). It is
 * set there to "customers", so the pay page charges the price plus the fee.
 * If that switch is ever flipped back, set this to false in the same commit,
 * or checkout will warn buyers about a fee they are not charged.
 */
export const FEE_PAID_BY_BUYER = true;

/**
 * Paystack's fee for a local (Nigerian) payment when the buyer pays it:
 * 1.5%, plus NGN 100 from NGN 2,500 up, never more than NGN 2,000. Paystack
 * grosses the charge up so the full price still arrives. Returns minor units,
 * or null for a currency we cannot speak for. International cards cost more.
 */
export function buyerFeeMinor(amountMinor: number, currency: string): number | null {
  if (currency !== "NGN" || amountMinor <= 0) return null;
  const flat = amountMinor >= 250_000 ? 10_000 : 0;
  const fee = Math.ceil((amountMinor + flat) / (1 - 0.015)) - amountMinor;
  return Math.min(fee, 200_000);
}
