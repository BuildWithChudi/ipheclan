import type { ReactNode } from "react";

/**
 * Anton, the headline face, has no naira sign, so "₦" used to fall back to a
 * thinner font beside heavy numerals. In display type we draw it instead: the
 * face's own "N" with the two bars laid across it (see `.naira` in
 * globals.css). Screen readers still get the real character.
 */
export function withNaira(text: string): ReactNode {
  if (!text.includes("₦")) return text;
  const [before, after] = text.split("₦");
  return (
    <>
      {before}
      <span className="sr-only">₦</span>
      <span aria-hidden className="naira">
        N
      </span>
      {after}
    </>
  );
}
