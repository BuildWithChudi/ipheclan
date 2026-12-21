"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { EASE } from "./ui";

type Peek = { visible: boolean; items: { name: string; image: string | null }[] };

/**
 * The way into the shop that is not a nav link: a tab on the left edge of the
 * page. It tucks itself away while you scroll and comes back when you stop,
 * so it never sits on top of what you are reading. With a mouse, pointing at
 * it opens a small drawer with what is on the shelf. It does not exist until
 * the shop switch in the admin is on.
 */
export default function ShopTab() {
  const reduce = useReducedMotion();
  const [peek, setPeek] = useState<Peek | null>(null);
  const [tucked, setTucked] = useState(false);
  const [open, setOpen] = useState(false);
  const timer = useRef<number>();

  useEffect(() => {
    let stop = false;
    // Let the page settle first: this is never the most important request.
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/shop-peek");
        if (res.ok && !stop) setPeek((await res.json()) as Peek);
      } catch {
        // no tab is a fine outcome
      }
    }, 1400);
    return () => {
      stop = true;
      clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    if (!peek?.visible || reduce) return;
    const onScroll = () => {
      setTucked(true);
      setOpen(false);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setTucked(false), 650);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer.current);
    };
  }, [peek?.visible, reduce]);

  if (!peek?.visible) return null;
  const names = peek.items.map((i) => i.name).join(" · ");
  const shots = peek.items.filter((i) => i.image).slice(0, 2);

  return (
    <motion.aside
      aria-label="Shop"
      initial={{ x: "-100%" }}
      animate={{ x: tucked ? "calc(-100% + 6px)" : 0 }}
      transition={{ duration: reduce ? 0 : 0.6, ease: EASE }}
      className="fixed left-0 top-1/2 z-[43] -translate-y-1/2"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <Link
        href="/shop"
        data-cursor="hover"
        aria-label={`Shop the merch: ${names}`}
        className="group flex items-stretch border border-l-0 border-fg/20 bg-bg/85 text-fg backdrop-blur-md transition-colors duration-300 hover:border-accent focus-visible:border-accent"
      >
        <span className="flex w-6 flex-col items-center gap-3 py-4 sm:w-9 sm:py-5">
          <span className="relative flex h-1.5 w-1.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/70 motion-reduce:hidden" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
          </span>
          <span
            className="font-mono text-[10px] uppercase leading-none tracking-[0.3em] sm:text-xs"
            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
          >
            Merch
          </span>
          <ArrowUpRight size={14} aria-hidden className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>

        {/* The drawer. Mouse only: on touch the tab goes straight to the shop. */}
        <motion.span
          aria-hidden
          initial={false}
          animate={{ width: open ? "auto" : 0, opacity: open ? 1 : 0 }}
          transition={{ duration: reduce ? 0 : 0.45, ease: EASE }}
          className="hidden overflow-hidden [@media(hover:hover)_and_(pointer:fine)]:block"
        >
          <span className="flex h-full items-center gap-4 border-l border-fg/15 py-3 pl-4 pr-5">
            {shots.length > 0 ? (
              <span className="flex shrink-0 gap-1.5">
                {shots.map((s) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={s.name} src={s.image!} alt="" loading="lazy" className="h-[4.5rem] w-[3.6rem] bg-surface object-cover" />
                ))}
              </span>
            ) : null}
            <span className="flex w-40 flex-col gap-1.5">
              <span className="font-display text-2xl uppercase leading-none tracking-tight">The shop</span>
              <span className="font-sans text-xs leading-snug text-muted">{names}</span>
            </span>
          </span>
        </motion.span>
      </Link>
    </motion.aside>
  );
}
