/**
 * A band of the event's facts that never stops moving. Pure CSS: two copies
 * of the same row slide left by exactly one copy's width, so the loop has no
 * seam. Decorative, so hidden from screen readers (the facts are in the page).
 */
export default function Ticker({ items }: { items: string[] }) {
  const row = [...items, ...items, ...items];
  return (
    <div aria-hidden className="ticker overflow-hidden border-y border-line bg-bg py-5 sm:py-7">
      <div className="ticker-track flex w-max">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {row.map((item, i) => (
              <span key={`${copy}-${i}`} className="flex items-center">
                <span
                  className={`whitespace-nowrap font-display uppercase leading-none tracking-tight ${
                    i % 2 === 0 ? "text-fg" : "ticker-outline"
                  }`}
                  style={{ fontSize: "clamp(2rem, 5vw, 4rem)" }}
                >
                  {item}
                </span>
                <span className="mx-6 h-2 w-2 shrink-0 bg-accent sm:mx-10 sm:h-2.5 sm:w-2.5" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
