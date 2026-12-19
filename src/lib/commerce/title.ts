/**
 * Event titles are written "Meet & Greet · Lagos". Set large, the dot ends up
 * alone at the end of a line, so headings break on it instead of printing it.
 */
export function titleLines(title: string): string[] {
  const parts = title.split(/\s+[·|]\s+/).map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [title];
}
