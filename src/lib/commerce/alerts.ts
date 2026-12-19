/**
 * Tells the developer when something breaks, without anyone having to read
 * server logs. Set ALERT_WEBHOOK_URL to a Discord or Slack "incoming webhook"
 * address and each distinct failure posts one short message there.
 *
 * It never throws and never waits long: reporting a problem must not become
 * one. It sends what failed and the error's own message, never a key, a
 * payload or a buyer's details.
 */
const lastSent = new Map<string, number>();
const QUIET_MS = 60_000;

export function reportError(where: string, err: unknown, detail?: string): void {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "unknown error";
  console.error(`[alert] ${where}: ${message}${detail ? ` (${detail})` : ""}`);

  const url = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!url || !/^https:\/\//.test(url)) return;

  // The same failure repeating (every page load while the database is down,
  // say) sends once a minute, not once a request.
  const now = Date.now();
  if (now - (lastSent.get(where) ?? 0) < QUIET_MS) return;
  lastSent.set(where, now);
  if (lastSent.size > 200) lastSent.clear();

  const env = process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown";
  const text = `ipheclan (${env}) · ${where}\n${message.slice(0, 500)}${detail ? `\n${detail.slice(0, 200)}` : ""}`;
  // `content` is what Discord reads, `text` is what Slack reads.
  void fetch(url, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: text, text }),
  }).catch(() => {});
}

/** Runs something optional. If it fails the page still loads, and you hear about it. */
export async function safe<T>(where: string, work: Promise<T>, fallback: T): Promise<T> {
  try {
    return await work;
  } catch (err) {
    reportError(where, err);
    return fallback;
  }
}
