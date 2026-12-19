// Class strings for the admin. Same tokens as the site, tuned for a phone held
// in one hand: big tap targets, 16px inputs, no hover-only affordances.

export const card = "border border-line bg-surface";

export const h1 = "font-display text-5xl uppercase leading-none tracking-tight text-fg md:text-6xl";

export const label = "font-mono text-xs uppercase tracking-widest text-muted";

export const input =
  "w-full rounded-none border border-fg/35 bg-bg px-4 py-3.5 font-sans text-base text-fg outline-none transition-[border-color,box-shadow] placeholder:text-muted/70 hover:border-fg/60 focus:border-accent focus:ring-1 focus:ring-accent aria-[invalid=true]:border-danger";

const btnBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-mono text-xs uppercase tracking-widest transition-colors disabled:opacity-50";

export const btnPrimary = `${btnBase} bg-accent text-ink hover:bg-accent/90`;
export const btnGhost = `${btnBase} border border-fg/70 text-fg hover:border-fg`;
export const btnDanger = `${btnBase} border border-danger text-danger hover:bg-danger hover:text-white`;

export const pill = "inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-xs uppercase tracking-widest";

/** "Live", "Checked in", "Opted in": the one filled pill. Reads in both themes. */
export const pillOn = "border-accent bg-accent text-ink";
