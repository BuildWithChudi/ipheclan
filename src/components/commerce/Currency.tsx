"use client";

import { createContext, ReactNode, useContext, useState } from "react";
import { formatMoney } from "@/lib/commerce/format";
import Select from "@/components/ui/Select";
import { withNaira } from "./Naira";

type Display = "NGN" | "GBP" | "USD" | "EUR" | "CAD" | "GHS";
type Rates = Partial<Record<Display, number>>;
type State = { currency: Display; rates: Rates | null };

const NAMES: Record<Display, string> = {
  NGN: "Naira (₦)",
  GBP: "Pounds (£)",
  USD: "US dollars ($)",
  EUR: "Euros (€)",
  CAD: "Canadian dollars (CA$)",
  GHS: "Cedis (GH₵)",
};

const Ctx = createContext<{ state: State; set: (c: Display) => void }>({
  state: { currency: "NGN", rates: null },
  set: () => undefined,
});

export function CurrencyProvider({ initial, children }: { initial: State; children: ReactNode }) {
  const [state, setState] = useState(initial);
  const set = (currency: Display) => {
    setState((s) => ({ ...s, currency }));
    document.cookie = `iphe_ccy=${currency}; path=/; max-age=31536000; samesite=lax`;
  };
  return <Ctx.Provider value={{ state, set }}>{children}</Ctx.Provider>;
}

/**
 * Converts a price for display. Always rounds UP to a whole unit, so the
 * figure shown is never less than what the bank will take.
 */
function convert(amountMinor: number, base: string, state: State): string | null {
  if (state.currency === base || base !== "NGN") return null;
  const rate = state.rates?.[state.currency];
  if (!rate) return null;
  const whole = Math.ceil((amountMinor / 100) * rate - 1e-9);
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: state.currency,
    maximumFractionDigits: 0,
  }).format(whole);
}

/**
 * A price tag. The real (naira) price always leads, because that is what is
 * charged. When the visitor has another currency selected, the converted
 * figure follows as "about £7", smaller: on its own line (`stack`) or inline.
 */
export function Money({
  amountMinor,
  currency,
  stack = false,
  display = false,
  approxClassName = "",
}: {
  amountMinor: number;
  currency: string;
  stack?: boolean;
  /** Headline-size type: draw the naira sign from the headline face. */
  display?: boolean;
  approxClassName?: string;
}) {
  const { state } = useContext(Ctx);
  const real = formatMoney(amountMinor, currency);
  const shown = convert(amountMinor, currency, state);
  const price = display ? withNaira(real) : real;
  if (!shown) return <>{price}</>;
  return (
    <>
      {price}
      <span className={`${stack ? "mt-2 block" : "ml-2 inline-block"} whitespace-nowrap font-sans text-sm font-normal normal-case tracking-normal text-muted ${approxClassName}`}>
        about {shown}
      </span>
    </>
  );
}

/** Just the converted figure ("About £7"), for use inside a sentence. */
export function Approx({ amountMinor, currency }: { amountMinor: number; currency: string }) {
  const { state } = useContext(Ctx);
  const shown = convert(amountMinor, currency, state);
  return shown ? <>About {shown}</> : null;
}

/** True when prices are being shown converted (so a note is worth showing). */
export function useConverted(base = "NGN") {
  const { state } = useContext(Ctx);
  return state.currency !== base && !!state.rates?.[state.currency];
}

/** "Prices in [Pounds]": a native select, so it works everywhere and for everyone. */
export function CurrencyPicker({ className = "" }: { className?: string }) {
  const { state, set } = useContext(Ctx);
  const options = (Object.keys(NAMES) as Display[]).filter((c) => c === "NGN" || state.rates?.[c]);
  if (options.length < 2) return null;
  const converted = state.currency !== "NGN";
  return (
    <div className={className}>
      <div className="inline-flex flex-col items-start gap-2 whitespace-nowrap font-mono text-xs uppercase tracking-widest text-muted sm:flex-row sm:items-center sm:gap-3">
        Show prices in
        <Select
          variant="pill"
          ariaLabel="Show prices in"
          value={state.currency}
          onChange={(v) => set(v as Display)}
          options={options.map((c) => ({ value: c, label: NAMES[c] }))}
        />
      </div>
      {converted ? (
        <p className="mt-2.5 max-w-xs font-sans text-sm leading-snug text-fg/65">
          You pay in naira. The other figure is a guide, rounded up; your bank sets the final rate.
        </p>
      ) : null}
    </div>
  );
}
