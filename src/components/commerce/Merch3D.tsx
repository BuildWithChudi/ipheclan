"use client";

import { useRef } from "react";
import type { MerchKind } from "@/lib/commerce/merch";

/**
 * The studio render that stands in for a product with no photo yet (files in
 * public/merch, made in Blender, see docs/COMMERCE.md). It is a mock-up of the
 * item, not a photo of it: once the admin uploads a real photo, that is shown
 * instead. On a mouse the picture shifts a little against its frame, like
 * looking at a print under glass.
 */
export default function Merch3D({
  kind,
  alt,
  eager = false,
  className = "",
}: {
  kind: MerchKind;
  alt: string;
  eager?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || window.matchMedia("(hover: none), (pointer: coarse)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--shift-x", `${(((e.clientX - r.left) / r.width - 0.5) * -3).toFixed(2)}%`);
    el.style.setProperty("--shift-y", `${(((e.clientY - r.top) / r.height - 0.5) * -3).toFixed(2)}%`);
  };
  const onLeave = () => {
    ref.current?.style.setProperty("--shift-x", "0%");
    ref.current?.style.setProperty("--shift-y", "0%");
  };

  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={`merch-shot relative h-full w-full overflow-hidden bg-surface ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/merch/${kind}.webp`}
        alt={alt}
        width={960}
        height={1200}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="h-full w-full object-cover"
      />
    </div>
  );
}
