"use client";

import { useState } from "react";
import { clsx } from "clsx";
import MagneticCTA from "@/components/MagneticCTA";
import Stepper from "./Stepper";
import { eyebrow } from "./ui";

type Props = {
  slug: string;
  maxPerOrder: number;
  left: number;
  variants: { id: string; name: string; stock: number }[];
};

/** Size and quantity for a shop product. Sold-out sizes cannot be picked. */
export default function ProductBuy({ slug, maxPerOrder, left, variants }: Props) {
  const [variantId, setVariantId] = useState(variants.find((v) => v.stock > 0)?.id ?? "");
  const [qty, setQty] = useState(1);

  const available = variants.length ? variants.find((v) => v.id === variantId)?.stock ?? 0 : left;
  const soldOut = variants.length ? variants.every((v) => v.stock <= 0) : left <= 0;
  const max = Math.max(1, Math.min(maxPerOrder, available));
  const quantity = Math.min(qty, max);

  if (soldOut) {
    return (
      <div className="border border-line p-6">
        <p className="font-display text-4xl uppercase leading-none tracking-tight text-fg">Sold out.</p>
        <p className="mt-3 font-sans text-base text-fg/65">
          This one&apos;s gone. Keep an eye on the Clan for the next drop.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {variants.length > 0 ? (
        <div>
          <p className={eyebrow}>Size</p>
          <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
            {variants.map((v) => {
              const gone = v.stock <= 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={v.id === variantId}
                  aria-label={gone ? `${v.name}, sold out` : v.name}
                  disabled={gone}
                  onClick={() => {
                    setVariantId(v.id);
                    setQty(1);
                  }}
                  data-cursor="hover"
                  className={clsx(
                    "min-h-12 min-w-14 border px-4 font-mono text-xs uppercase tracking-widest transition-colors",
                    v.id === variantId ? "border-fg bg-fg text-bg" : "border-line text-fg hover:border-fg",
                    gone && "text-muted line-through opacity-50 hover:border-line"
                  )}
                >
                  {v.name}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-5">
        <Stepper value={quantity} max={max} onChange={setQty} label="Quantity" />
        {available <= 3 ? (
          <span className="font-mono text-xs uppercase tracking-widest text-fg">Only {available} left</span>
        ) : null}
      </div>

      <div>
        <MagneticCTA
          variant="primary"
          href={`/checkout?product=${encodeURIComponent(slug)}${variantId ? `&variant=${variantId}` : ""}&qty=${quantity}`}
        >
          Buy now
        </MagneticCTA>
      </div>
    </div>
  );
}
