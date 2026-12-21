"use client";

import { ReactNode } from "react";
import { motion } from "framer-motion";
import HeroBackground, { type HeroClip } from "@/components/HeroBackground";
import { EASE } from "./ui";

/**
 * Full-screen video hero for the events pages. The section carries `isolate`
 * because HeroBackground sits at -z-10 (see CLAUDE.md).
 *
 * The title is given as lines and each line rises out of its own mask, one
 * after the other. Sizes step down as the longest line gets longer, so a long
 * event name never wraps mid-word on a phone.
 */
export default function PageHero({
  eyebrow,
  title,
  lines = [],
  clips,
  children,
  cue,
  short = false,
}: {
  eyebrow: string;
  title: string[];
  lines?: string[];
  clips: HeroClip[];
  children?: ReactNode;
  /** Label for the scroll cue at the foot of the hero. */
  cue?: string;
  /** A shorter band, so what follows is on screen when the page loads. */
  short?: boolean;
}) {
  const longest = Math.max(...title.map((l) => l.length), 1);
  // Anton is roughly 0.42em wide per character in capitals.
  const vw = Math.min(17, Math.max(8, 190 / longest));
  const start = 0.15;

  return (
    <section
      className={`relative isolate flex flex-col items-center justify-center overflow-hidden bg-bg px-6 pt-32 text-center md:px-10 ${
        short ? "min-h-[52svh] pb-20 md:min-h-[60svh]" : "min-h-[100svh] pb-28"
      }`}
    >
      <HeroBackground clips={clips} />

      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="relative font-mono text-xs uppercase tracking-widest text-fg/70"
      >
        {eyebrow}
      </motion.p>

      <h1
        aria-label={title.join(", ")}
        className="mt-7 font-display uppercase leading-[0.92] tracking-tight text-fg"
        style={{ fontSize: `clamp(3.25rem, ${vw}vw, 11.5rem)` }}
      >
        {title.map((line, i) => (
          <span key={line + i} aria-hidden className="block overflow-hidden pb-[0.04em] pt-[0.08em]">
            <motion.span
              className="block whitespace-nowrap will-change-transform"
              initial={{ y: "108%" }}
              animate={{ y: 0 }}
              transition={{ delay: start + i * 0.12, duration: 1, ease: EASE }}
            >
              {line}
            </motion.span>
          </span>
        ))}
      </h1>

      {lines.length > 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: start + title.length * 0.12 + 0.25, duration: 0.8, ease: EASE }}
          className="mt-8 flex max-w-2xl flex-col items-center gap-2.5 font-mono text-xs uppercase leading-relaxed tracking-widest text-fg sm:text-sm"
        >
          {lines.map((line) => (
            <span key={line} className="text-balance">
              {line}
            </span>
          ))}
        </motion.div>
      ) : null}

      {children ? (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: start + title.length * 0.12 + 0.45, duration: 0.7, ease: EASE }}
          className="mt-10 flex flex-col items-center gap-5"
        >
          {children}
        </motion.div>
      ) : null}

      {cue ? (
        <motion.div
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.6, duration: 0.8 }}
          className="pointer-events-none absolute inset-x-0 bottom-7 flex flex-col items-center gap-3"
        >
          <span className="font-mono text-xs uppercase tracking-widest text-fg/60">{cue}</span>
          <span className="relative block h-9 w-px overflow-hidden bg-fg/20">
            <span className="cue-drop absolute inset-x-0 top-0 block h-1/2 bg-fg" />
          </span>
        </motion.div>
      ) : null}
    </section>
  );
}
