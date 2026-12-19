"use client";

import { ReactNode, useRef } from "react";

/**
 * Leans its child toward the pointer by a few degrees and moves a soft light
 * across it, like a printed ticket turned in the hand. Mouse only: on touch
 * and with reduced motion it does nothing at all.
 */
export default function Tilt({
  children,
  max = 5,
  className,
}: {
  children: ReactNode;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  const still = () =>
    typeof window === "undefined" ||
    window.matchMedia("(hover: none), (pointer: coarse)").matches ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || still()) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.transition = "transform 120ms ease-out";
      el.style.transform = `perspective(1100px) rotateX(${((0.5 - py) * max).toFixed(2)}deg) rotateY(${((px - 0.5) * max).toFixed(2)}deg)`;
      el.style.setProperty("--sheen-x", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--sheen-y", `${(py * 100).toFixed(1)}%`);
      el.style.setProperty("--sheen-o", "1");
    });
  };

  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    el.style.transition = "transform 700ms cubic-bezier(0.22, 1, 0.36, 1)";
    el.style.transform = "";
    el.style.setProperty("--sheen-o", "0");
  };

  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={`relative ${className ?? ""}`}>
      {children}
      <span
        aria-hidden
        className="tilt-sheen pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{ opacity: "var(--sheen-o, 0)" }}
      />
    </div>
  );
}
