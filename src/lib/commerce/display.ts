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
