// Small charts for the admin home. Plain markup and CSS: no chart library, and
// they pick up the theme colours on their own. Each one grows in on load.

export type DayBar = { key: string; label: string; count: number; isToday: boolean };

/** Tickets sold per day. One bar a day, the number printed above it. */
export function SalesByDay({ days }: { days: DayBar[] }) {
  const top = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((n, d) => n + d.count, 0);
  return (
    <figure>
      <figcaption className="sr-only">
        Tickets sold per day over the last {days.length} days. {total} in total.
      </figcaption>
      <div className="flex h-40 items-end gap-1 sm:gap-1.5" aria-hidden>
        {days.map((d, i) => (
          <div key={d.key} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${d.label}: ${d.count}`}>
            <span className={`mb-1.5 text-center font-mono text-xs tabular-nums ${d.count > 0 ? "text-fg" : "text-transparent"}`}>
              {d.count}
            </span>
            <span
              className={`chart-grow block w-full ${d.count > 0 ? (d.isToday ? "bg-fg" : "bg-fg/40") : "bg-line"}`}
              style={{
                height: d.count > 0 ? `${Math.max(6, (d.count / top) * 100)}%` : "2px",
                animationDelay: `${i * 35}ms`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex justify-between border-t border-line pt-2.5 font-mono text-xs uppercase tracking-widest text-muted" aria-hidden>
        <span>{days[0]?.label}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}

/** The room as one bar: checked in, sold, and what is still open. */
export function RoomBar({ sold, checkedIn, capacity }: { sold: number; checkedIn: number; capacity: number }) {
  const pct = (n: number) => (capacity > 0 ? `${(n / capacity) * 100}%` : "0%");
  return (
    <div>
      <div
        className="flex h-3 w-full overflow-hidden bg-line ring-1 ring-inset ring-fg/15"
        role="img"
        aria-label={`${sold} of ${capacity} sold, ${checkedIn} checked in`}
      >
        <span className="chart-wipe block h-full bg-fg" style={{ width: pct(checkedIn) }} />
        <span className="chart-wipe block h-full bg-accent" style={{ width: pct(Math.max(0, sold - checkedIn)) }} />
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs uppercase tracking-widest text-muted">
        <li className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 bg-accent ring-1 ring-inset ring-fg/20" /> Sold · <b className="font-medium text-fg">{sold}</b>
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 bg-fg" /> In the room · <b className="font-medium text-fg">{checkedIn}</b>
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 border border-muted" /> Open · <b className="font-medium text-fg">{Math.max(0, capacity - sold)}</b>
        </li>
      </ul>
    </div>
  );
}
