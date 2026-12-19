"use client";

import { motion } from "framer-motion";
import { EASE } from "./ui";

/**
 * Every spot in the room, drawn. Open ones are outlined, taken ones are
 * filled in, and the next one to go pulses in the accent. People read a
 * picture of what is left faster than a number, and it makes a small room
 * look as small as it is.
 */
export default function SpotsGrid({ total, left }: { total: number; left: number }) {
  if (total <= 0 || total > 200) return null;
  const taken = Math.max(0, Math.min(total, total - left));
  const cols = total <= 30 ? 6 : total <= 80 ? 10 : 20;

  return (
    <div
      aria-hidden
      className="grid w-full max-w-[34rem] gap-1.5 sm:gap-2"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: total }, (_, i) => {
        const isTaken = i < taken;
        const isNext = i === taken && left > 0;
        return (
          <motion.span
            key={i}
            initial={{ opacity: 0, scale: 0.4 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ delay: 0.15 + i * 0.012, duration: 0.45, ease: EASE }}
            className={`aspect-square transition-colors duration-700 ${
              isTaken
                ? "bg-fg/25"
                : isNext
                  ? "spot-next bg-accent"
                  : "border border-fg/35"
            }`}
          />
        );
      })}
    </div>
  );
}
