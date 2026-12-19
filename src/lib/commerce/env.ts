// The only place environment variables are read for commerce. Server-side only:
// none of these are NEXT_PUBLIC, so none can reach the browser bundle.

const read = (name: string) => {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
};

export const isProduction = () => process.env.NODE_ENV === "production";

export function supabaseEnv() {
  const raw = read("SUPABASE_URL");
  const serviceKey = read("SUPABASE_SERVICE_ROLE_KEY");
  if (!raw || !serviceKey) return null;
  // People paste this from different Supabase screens: with quotes, with a
  // trailing slash, or with "/rest/v1/" on the end. Only the origin is wanted.
  let url: string;
  try {
    const parsed = new URL(raw.replace(/^["']|["']$/g, ""));
    if (parsed.protocol !== "https:" && parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
      throw new Error("not https");
    }
    url = parsed.origin;
  } catch {
    throw new Error(
      "SUPABASE_URL in .env.local must look like https://<project>.supabase.co. " +
        "It is the Project URL from Supabase, not a database connection string."
    );
  }
  return { url, serviceKey: serviceKey.replace(/^["']|["']$/g, "") };
}

/** Public origin of the site, used in emails, QR codes and payment redirects. */
export function siteUrl() {
  return (read("SITE_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Which payment provider is live. Unset means "mock" while developing and
 * "none" in production, so a deploy with no provider configured can never
 * hand out tickets for free.
 */
export function paymentProviderName(): string {
  const chosen = read("PAYMENT_PROVIDER");
  if (chosen) {
    // The mock takes no money. Never let it run on the live Vercel deployment.
    if (chosen === "mock" && process.env.VERCEL_ENV === "production") return "none";
    // Same for Paystack test keys: a test payment is free, so on the live site
    // it would hand out real tickets for nothing.
    if (chosen === "paystack") {
      const key = read("PAYSTACK_SECRET_KEY");
      if (!key) return "none";
      if (key.includes("_test_") && process.env.VERCEL_ENV === "production") return "none";
    }
    return chosen;
  }
  return isProduction() ? "none" : "mock";
}

/**
 * The key the site calls Paystack with. Server only. A restricted key
 * (rk_test_... / rk_live_...) with Transactions and Disputes & Refunds set to
 * Write, or an older full secret key (sk_...).
 */
export function paystackSecretKey() {
  return read("PAYSTACK_SECRET_KEY") ?? null;
}

/**
 * The name buyers will see on the payment page and their bank alert, when it
 * is not "Iphe Clan" (PAYMENT_MERCHANT_NAME). Checkout says so up front, so
 * nobody backs out at an unfamiliar name.
 */
export function paymentMerchantName() {
  return read("PAYMENT_MERCHANT_NAME") ?? null;
}

/** Paystack's webhook signing secret (whsec_...). Proves a payment notice is theirs. */
export function paystackWebhookSecret() {
  return read("PAYSTACK_WEBHOOK_SECRET") ?? null;
}

/** True when payments are real money, false for the mock and for test keys. */
export function paymentsAreLive() {
  return paymentProviderName() === "paystack" && !!paystackSecretKey()?.includes("_live_");
}

export function mockWebhookSecret() {
  return read("MOCK_WEBHOOK_SECRET") ?? "mock-secret-for-local-development";
}

export function resendEnv() {
  const apiKey = read("RESEND_API_KEY");
  const from = read("EMAIL_FROM");
  return apiKey && from ? { apiKey, from } : null;
}

export function adminEmails(): string[] {
  return (read("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Signs admin session cookies and salts IP hashes. */
export function appSecret(): string {
  const secret = read("APP_SECRET");
  if (secret) return secret;
  if (isProduction()) throw new Error("APP_SECRET is not set");
  return "dev-only-secret-not-for-production";
}

/** Fake, clearly-labelled sample data. Memory store only. */
export const demoSeedEnabled = () => read("COMMERCE_DEMO") === "1";
