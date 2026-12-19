"use client";

import { ReactNode } from "react";
import { motion } from "framer-motion";
import { EASE } from "./ui";

/** The site's standard entrance: fade up once, when scrolled into view. */
export default function Reveal({
  children,
  delay = 0,
  y = 30,
  className,
  immediate = false,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  /** Animate on mount instead of on scroll (for content above the fold). */
  immediate?: boolean;
}) {
  const shown = { opacity: 1, y: 0 };
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      {...(immediate
        ? { animate: shown }
        : { whileInView: shown, viewport: { once: true, amount: 0.2 } })}
      transition={{ delay, duration: 0.8, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
