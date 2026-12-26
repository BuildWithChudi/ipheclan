// Ticket codes and order numbers. Safe to import from client components.

// Crockford base32: no I, L, O or U, so codes survive being read aloud.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function randomString(length: number) {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % 32]; // 256 is a multiple of 32: no bias
  return out;
}

/** 12 characters = 60 bits. The code is the ticket, so it must be unguessable. */
export const generateTicketCode = () => randomString(12);

export const generateOrderNumber = () => `IPH-${randomString(6)}`;

/**
 * Guest tickets (given away by the organiser, nothing paid) get their own
 * prefix, so anyone reading a list can tell them from sales at a glance and
 * the code can too, without another database column.
 */
const GUEST_PREFIX = "GST-";
export const generateGuestOrderNumber = () => `${GUEST_PREFIX}${randomString(6)}`;
export const isGuestOrderNumber = (number: string | null | undefined) =>
  !!number && number.startsWith(GUEST_PREFIX);

/** ABCD-EFGH-JKMN, for humans. */
export const formatTicketCode = (code: string) =>
  code.replace(/(.{4})(?=.)/g, "$1-");

/**
 * Accepts a typed code, a formatted code, or the full ticket URL from the QR,
 * and returns the bare code (or "" if nothing code-shaped is there).
 */
export function normalizeTicketCode(input: string): string {
  let raw = input.trim();
  const fromUrl = raw.match(/\/t\/([^/?#]+)/);
  if (fromUrl) raw = fromUrl[1];
  const code = raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return code.length === 12 ? code : "";
}
