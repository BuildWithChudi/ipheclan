// Shared by server pages and the client drawing component.

export type MerchKind = "tee" | "wristband" | "stickers" | "photocard" | "tote" | "keyholder";

/** Which drawing fits a product, going by its slug or name. Null = none. */
export function merchKind(text: string): MerchKind | null {
  const t = text.toLowerCase();
  if (/tee|shirt/.test(t)) return "tee";
  if (/wrist|band/.test(t)) return "wristband";
  if (/sticker/.test(t)) return "stickers";
  if (/photo|card/.test(t)) return "photocard";
  if (/tote|bag/.test(t)) return "tote";
  if (/key/.test(t)) return "keyholder";
  return null;
}
