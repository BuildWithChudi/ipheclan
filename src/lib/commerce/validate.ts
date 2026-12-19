import type { CustomerInput, Shipping } from "./types";

export type FieldErrors = Record<string, string>;

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

/** Checks and tidies what a buyer typed. Never trusts the browser. */
export function parseCustomer(raw: Record<string, unknown>): {
  customer: CustomerInput;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const name = clean(raw.name, 80);
  const email = clean(raw.email, 160).toLowerCase();
  const phone = clean(raw.phone, 24).replace(/[^\d+]/g, "");
  const city = clean(raw.city, 80);
  const country = clean(raw.country, 2).toUpperCase();
  const instagram = clean(raw.instagram, 40).replace(/^@+/, "");

  if (name.length < 2) errors.name = "Enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "Enter a valid email address.";
  if (phone.replace(/\D/g, "").length < 7) errors.phone = "Enter a phone or WhatsApp number.";
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) {
    errors.instagram = "That does not look like an Instagram handle.";
  }

  return {
    customer: {
      name,
      email,
      phone,
      city,
      country,
      instagram,
      marketingConsent: raw.marketingConsent === true || raw.marketingConsent === "on",
    },
    errors,
  };
}

export function parseShipping(raw: Record<string, unknown>): {
  shipping: Shipping;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};
  const shipping: Shipping = {
    address: clean(raw.address, 200),
    city: clean(raw.shippingCity ?? raw.city, 80),
    postcode: clean(raw.postcode, 16),
    country: clean(raw.shippingCountry, 2).toUpperCase(),
  };
  if (shipping.address.length < 5) errors.address = "Enter the delivery address.";
  if (shipping.city.length < 2) errors.shippingCity = "Enter the delivery city.";
  if (!shipping.country) errors.shippingCountry = "Choose a country.";
  return { shipping, errors };
}
