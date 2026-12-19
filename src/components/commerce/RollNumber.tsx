"use client";

import { AnimatePresence, motion } from "framer-motion";
import { EASE } from "./ui";

/**
 * A number whose digits roll like a departure board when they change. Each
 * digit sits in its own mask; the old one leaves upward as the new one arrives
 * from below. `tabular-nums` keeps the width still while it moves.
 */
export default function RollNumber({
  value,
  pad = 0,
  className,
}: {
  value: number;
  pad?: number;
  className?: string;
}) {
  const chars = String(Math.max(0, value)).padStart(pad, "0").split("");
  return (
    <span className={`inline-flex tabular-nums ${className ?? ""}`} aria-hidden>
      {chars.map((ch, i) => (
        <span key={chars.length - i} className="relative inline-block overflow-hidden" style={{ lineHeight: 1 }}>
          {/* Holds the width and height; the moving copies sit over it. */}
          <span className="invisible block">{ch}</span>
          <AnimatePresence initial={false}>
            <motion.span
              key={ch}
              className="absolute inset-0 block"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "-100%" }}
              transition={{ duration: 0.55, ease: EASE }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
}
