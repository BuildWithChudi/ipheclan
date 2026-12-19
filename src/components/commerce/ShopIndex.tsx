"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Money } from "./Currency";

export type ShopItem = {
  slug: string;
  name: string;
  /** Uploaded photo, or the stand-in render. Null if there is neither. */
  image: string | null;
  /** Null until a price is set. */
  priceMinor: number | null;
  currency: string;
  status: "soon" | "sold-out" | "available";
  note: string;
};

const STATUS: Record<ShopItem["status"], string> = {
  soon: "Coming soon",
  "sold-out": "Out of stock",
  available: "In stock",
};

/**
 * The shop as a catalogue page. On a wide screen the names run down the right
 * in headline type and one tall "stage" on the left stays put, showing
 * whichever item is under the pointer (or keyboard focus); the picture wipes
 * up from the bottom as it changes. On phones and tablets there is no hover,
 * so every item carries its own picture and the stage is not rendered.
 */
export default function ShopIndex({ items }: { items: ShopItem[] }) {
  const [active, setActive] = useState(0);
  const was = useRef(0);
  const pick = (i: number) => {
    if (i === active) return;
    was.current = active;
    setActive(i);
  };
  const current = items[active];
  const pad = (n: number) => String(n).padStart(2, "0");
  // If every item is in the same state, say it once (the page header does) instead of on each picture.
  const uniform = items.every((i) => i.status === items[0]?.status);

  return (
    <div className="grid grid-cols-1 gap-x-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-x-24">
      {/* Stage: wide screens only */}
      <div className="hidden lg:block">
        <div className="sticky top-28">
          <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface">
            {items.map((item, i) =>
              item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={item.slug}
                  src={item.image}
                  alt=""
                  aria-hidden
                  loading={i === 0 ? "eager" : "lazy"}
                  data-on={i === active}
                  data-was={i === was.current && i !== active}
                  className="stage-shot absolute inset-0 h-full w-full object-cover"
                />
              ) : null
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 bg-gradient-to-t from-black/70 to-transparent p-5 pt-20">
              <p className="font-display text-6xl leading-[0.8] tracking-tight text-[#FAFAFA] tabular-nums">
                {pad(active + 1)}
                <span className="text-[#FAFAFA]/40"> / {pad(items.length)}</span>
              </p>
              <p className="text-right font-mono text-xs uppercase leading-relaxed tracking-widest text-[#FAFAFA]">
                {current.note}
                <br />
                <span className={current.status === "available" ? "text-accent" : "text-[#FAFAFA]/60"}>
                  {STATUS[current.status]}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <ol className="grid grid-cols-2 gap-x-4 gap-y-10 lg:block lg:border-t lg:border-line">
        {items.map((item, i) => {
          const on = i === active;
          return (
            <li key={item.slug} className="lg:border-b lg:border-line">
              <Link
                href={`/shop/${item.slug}`}
                data-cursor="hover"
                onPointerEnter={() => pick(i)}
                onFocus={() => pick(i)}
                className="group block outline-none lg:py-9"
              >
                {item.image ? (
                  <div className="relative mb-4 aspect-[4/5] w-full overflow-hidden bg-surface lg:hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.image} alt="" aria-hidden loading="lazy" className="h-full w-full object-cover" />
                    {uniform ? null : (
                      <span className="absolute left-2.5 top-2.5 bg-[#FAFAFA] px-2.5 py-1.5 font-mono text-xs uppercase tracking-widest text-[#0A0A0A]">
                        {STATUS[item.status]}
                      </span>
                    )}
                  </div>
                ) : null}
                <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[auto_1fr_auto] lg:items-baseline lg:gap-x-8">
                  <span className={`font-mono text-xs tabular-nums tracking-widest transition-colors duration-300 ${on ? "lg:text-accent" : ""} text-muted`}>
                    {pad(i + 1)}
                  </span>
                  <h2
                    className={`font-display text-[1.75rem] uppercase !leading-[0.9] tracking-tight text-fg transition-[opacity,transform] duration-500 ease-out min-h-[2lh] sm:text-4xl lg:min-h-0 lg:text-[clamp(2.25rem,5.2vw,4.75rem)] lg:group-hover:translate-x-2 ${on ? "lg:opacity-100" : "lg:opacity-45"}`}
                  >
                    {item.name}
                  </h2>
                  <span className="flex items-center gap-3 whitespace-nowrap font-mono text-xs uppercase tracking-widest text-fg lg:relative lg:pb-6">
                    <span className={item.status === "available" ? "" : "text-muted"}>
                      {item.priceMinor === null ? "Soon" : <Money amountMinor={item.priceMinor} currency={item.currency} />}
                    </span>
                    {item.status !== "available" ? (
                      <span className="absolute bottom-0 right-0 hidden text-muted lg:block">
                        {on ? <span className="text-fg">Notify me</span> : STATUS[item.status]}
                      </span>
                    ) : null}
                    <ArrowUpRight
                      size={18}
                      strokeWidth={1.5}
                      className={`hidden transition-[opacity,transform] duration-300 lg:block ${on ? "lg:translate-x-0 lg:opacity-100" : "lg:-translate-x-2 lg:opacity-0"}`}
                    />
                  </span>
                  <span className="font-sans text-sm text-fg/65 lg:hidden">
                    {item.status === "available" ? "In stock" : `${STATUS[item.status]} · get notified`}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
