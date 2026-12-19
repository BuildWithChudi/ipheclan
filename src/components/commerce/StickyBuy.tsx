"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown } from "lucide-react";
import { EASE } from "./ui";

/**
 * A bar pinned to the bottom of the screen on phones and tablets, so the way
 * to buy is always one thumb away. It appears once the hero has scrolled off
 * and gets out of the way while the tickets section itself is on screen.
 */
export default function StickyBuy({
  price,
  note,
  cta,
  target = "tickets",
}: {
  price: string;
  note: string;
  cta: string;
  target?: string;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    let inView = false;
    const update = () => setShow(window.scrollY > window.innerHeight * 0.7 && !inView);
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        update();
      },
      { rootMargin: "0px 0px -25% 0px" }
    );
    io.observe(el);
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, [target]);

  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          initial={{ y: "110%" }}
          animate={{ y: 0 }}
          exit={{ y: "110%" }}
          transition={{ duration: 0.5, ease: EASE }}
          className="fixed inset-x-0 bottom-0 z-[44] border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
          <div className="flex items-center justify-between gap-4 px-5 py-3">
            <div className="min-w-0">
              <p className="font-display text-2xl leading-none tracking-tight text-fg">{price}</p>
              <p className="mt-1.5 truncate font-mono text-xs uppercase tracking-widest text-muted">{note}</p>
            </div>
            <a
              href={`#${target}`}
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-accent px-6 font-mono text-xs uppercase tracking-widest text-bg"
            >
              {cta}
              <ArrowDown size={14} strokeWidth={2} />
            </a>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
