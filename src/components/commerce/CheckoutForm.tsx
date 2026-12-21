"use client";

import { useMemo, useState } from "react";
import { useFormState } from "react-dom";
import { startCheckoutAction, type FormState } from "@/app/actions/commerce";
import { formatMoney } from "@/lib/commerce/format";
import { buyerFeeMinor } from "@/lib/commerce/display";
import { Lock, ReceiptText, Timer } from "lucide-react";
import { Approx, useConverted } from "./Currency";
import Select from "@/components/ui/Select";
import ConsentBox from "./ConsentBox";
import Field from "./Field";
import Honeypot from "./Honeypot";
import Stepper from "./Stepper";
import SubmitCTA from "./SubmitCTA";
import { eyebrow, input, label as labelClass } from "./ui";

export type CheckoutLine = {
  productId: string;
  name: string;
  priceMinor: number;
  maxPerOrder: number;
  /** Units left when there are no sizes. */
  left: number;
  variants: { id: string; name: string; stock: number }[];
  photo: string | null;
};

type Props = {
  mode: "event" | "shop";
  title: string;
  subtitle: string;
  /** Who runs the payment page, by the name buyers know. */
  payBy: string;
  /** Set when the payment page shows a different name from the site's. */
  merchantName?: string | null;
  /** True when the payment company adds its fee on top at the pay page. */
  feeOnTop?: boolean;
  currency: string;
  main: CheckoutLine;
  initialQty: number;
  initialVariantId: string | null;
  addOns: CheckoutLine[];
  delivery: { country: string; name: string; feeMinor: number }[];
};

type Pick = { variantId: string | null; qty: number };

const firstInStock = (line: CheckoutLine) =>
  line.variants.find((v) => v.stock > 0)?.id ?? null;

const cap = (line: CheckoutLine, variantId: string | null) => {
  const left = line.variants.length
    ? line.variants.find((v) => v.id === variantId)?.stock ?? 0
    : line.left;
  return Math.max(0, Math.min(line.maxPerOrder, left));
};

export default function CheckoutForm(props: Props) {
  const { mode, title, subtitle, currency, main, addOns, delivery, payBy } = props;
  const [state, action] = useFormState<FormState, FormData>(startCheckoutAction, {});

  const [mainPick, setMainPick] = useState<Pick>({
    variantId: props.initialVariantId ?? firstInStock(main),
    qty: props.initialQty,
  });
  const [picks, setPicks] = useState<Record<string, Pick>>(() =>
    Object.fromEntries(addOns.map((a) => [a.productId, { variantId: firstInStock(a), qty: 0 }]))
  );
  const converted = useConverted(currency);
  const [country, setCountry] = useState(delivery[0]?.country ?? "");

  const mainQty = Math.max(1, Math.min(mainPick.qty, cap(main, mainPick.variantId) || 1));

  const { items, rows, subtotal } = useMemo(() => {
    const items: { productId: string; variantId: string | null; quantity: number }[] = [
      { productId: main.productId, variantId: main.variants.length ? mainPick.variantId : null, quantity: mainQty },
    ];
    const rows = [
      {
        key: main.productId,
        text: `${mainQty} × ${main.name}${
          main.variants.length ? ` (${main.variants.find((v) => v.id === mainPick.variantId)?.name ?? ""})` : ""
        }`,
        amount: main.priceMinor * mainQty,
      },
    ];
    for (const a of addOns) {
      const pick = picks[a.productId];
      if (!pick || pick.qty <= 0) continue;
      items.push({ productId: a.productId, variantId: a.variants.length ? pick.variantId : null, quantity: pick.qty });
      rows.push({
        key: a.productId,
        text: `${pick.qty} × ${a.name}${
          a.variants.length ? ` (${a.variants.find((v) => v.id === pick.variantId)?.name ?? ""})` : ""
        }`,
        amount: a.priceMinor * pick.qty,
      });
    }
    return { items, rows, subtotal: rows.reduce((n, r) => n + r.amount, 0) };
  }, [main, mainPick.variantId, mainQty, addOns, picks]);

  const fee = mode === "shop" ? delivery.find((d) => d.country === country)?.feeMinor ?? 0 : 0;
  const total = subtotal + fee;
  const payFee = props.feeOnTop ? buyerFeeMinor(total, currency) : null;

  const trust = (
    <ul className="flex max-w-md flex-col gap-2.5 font-sans text-sm leading-relaxed text-fg/65">
              <li className="flex gap-3">
                <Lock size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-fg" aria-hidden />
                <span>
                  You pay on a secure page run by <span className="text-fg">{payBy}</span>. Your card details never touch this site.
                  {props.merchantName ? (
                    <>
                      {" "}The payment page and your bank alert will say{" "}
                      <span className="text-fg">{props.merchantName}</span>, who collects for Iphe Clan.
                    </>
                  ) : null}
                </span>
              </li>
              <li className="flex gap-3">
                <Timer size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-fg" aria-hidden />
                <span>{mode === "event" ? "Your spot is" : "Your order is"} held for 15 minutes while you pay. After that it goes back on sale.</span>
              </li>
              <li className="flex gap-3">
                <ReceiptText size={15} strokeWidth={1.5} className="mt-0.5 shrink-0 text-fg" aria-hidden />
                <span>
                  {mode === "event" ? "Tickets are not refunded, except where the law requires it. " : ""}Something wrong? Email{" "}
                  <a href="mailto:contact@ipheclan.com" data-cursor="hover" className="text-fg underline underline-offset-4 transition-colors hover:text-accent">
                    contact@ipheclan.com
                  </a>
                  .
                </span>
              </li>
            </ul>
  );

  return (
    <form action={action} noValidate className="relative grid grid-cols-1 gap-12 lg:grid-cols-[1fr_400px] lg:gap-20">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <Honeypot />

      <div className="order-2 flex flex-col gap-14 lg:order-1">
        <fieldset className="flex flex-col gap-5">
          <legend className={`${eyebrow} mb-6`}>Your details</legend>
          <Field label="Full name" name="name" autoComplete="name" required error={state.fields?.name}
            hint={mode === "event" ? "As it should appear on the ticket." : undefined} />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" required
              error={state.fields?.email} hint="Check it's right. Your order is saved under it." />
            <Field label="Phone or WhatsApp" name="phone" type="tel" inputMode="tel" autoComplete="tel"
              placeholder="+234 801 234 5678" required error={state.fields?.phone} />
            <Field label="City" name="city" autoComplete="address-level2" optional error={state.fields?.city} />
            <Field label="Instagram" name="instagram" optional placeholder="@handle" autoCapitalize="none"
              autoCorrect="off" error={state.fields?.instagram} />
          </div>
        </fieldset>

        {mode === "event" && addOns.length > 0 ? (
          <fieldset>
            <legend className={`${eyebrow} mb-2`}>Add merch</legend>
            <p className="mb-6 font-sans text-sm text-muted">
              Optional. Pre-order now and collect it at the event.
            </p>
            <ul className="border-t border-line">
              {addOns.map((a) => {
                const pick = picks[a.productId];
                const max = cap(a, pick.variantId);
                const set = (next: Partial<Pick>) =>
                  setPicks((p) => ({ ...p, [a.productId]: { ...p[a.productId], ...next } }));
                return (
                  <li key={a.productId} className="flex flex-col gap-4 border-b border-line py-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-4">
                      {a.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.photo} alt="" className="h-16 w-16 shrink-0 bg-line object-cover" />
                      ) : null}
                      <div>
                        <p className="font-display text-2xl uppercase leading-none tracking-tight text-fg">{a.name}</p>
                        <p className="mt-2 font-mono text-xs uppercase tracking-widest text-muted">
                          {formatMoney(a.priceMinor, currency)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {a.variants.length > 0 ? (
                        <Select
                          variant="compact"
                          ariaLabel={`${a.name} size`}
                          value={pick.variantId ?? ""}
                          onChange={(v) => set({ variantId: v, qty: Math.min(pick.qty, cap(a, v)) })}
                          options={a.variants.map((v) => ({ value: v.id, label: `${v.name}${v.stock <= 0 ? " · sold out" : ""}`, disabled: v.stock <= 0 }))}
                        />
                      ) : null}
                      <Stepper value={Math.min(pick.qty, max)} min={0} max={max} onChange={(qty) => set({ qty })} label={a.name} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ) : null}

        {mode === "shop" ? (
          <fieldset className="flex flex-col gap-5">
            <legend className={`${eyebrow} mb-6`}>Delivery</legend>
            <div className="flex flex-col gap-2">
              <label htmlFor="shippingCountry" className={labelClass}>Country</label>
              <Select
                id="shippingCountry"
                name="shippingCountry"
                value={country}
                onChange={setCountry}
                invalid={Boolean(state.fields?.shippingCountry)}
                options={delivery.map((d) => ({
                  value: d.country,
                  label: `${d.name} · ${d.feeMinor > 0 ? formatMoney(d.feeMinor, currency) : "Free delivery"}`,
                }))}
              />
              <p className="font-sans text-sm text-muted">We only deliver to the countries listed.</p>
            </div>
            <Field label="Address" name="address" autoComplete="street-address" required error={state.fields?.address} />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label="Town or city" name="shippingCity" autoComplete="address-level2" required error={state.fields?.shippingCity} />
              <Field label="Postcode" name="postcode" autoComplete="postal-code" optional />
            </div>
          </fieldset>
        ) : null}

        <div className="flex flex-col gap-8 border-t border-line pt-10">
          <ConsentBox />
          {state.message ? (
            <p role="alert" className="border border-danger/60 px-4 py-3 font-sans text-sm text-danger">
              {state.message}
            </p>
          ) : null}
          <div className="flex flex-col gap-4">
            <div className="lg:hidden">{trust}</div>
            <SubmitCTA full pendingLabel="Holding your spot">
              Pay {formatMoney(total, currency)}
            </SubmitCTA>
          </div>
        </div>
      </div>

      <aside className="order-1 lg:sticky lg:top-28 lg:order-2 lg:self-start">
        <div className="border border-line p-6 lg:sticky lg:top-28">
          <p className={eyebrow}>Your order</p>
          <p className="mt-5 font-display text-4xl uppercase leading-[0.95] tracking-tight text-fg">{title.replace(/\s+·\s+/g, ", ")}</p>
          {subtitle ? <p className="mt-3 font-mono text-xs uppercase leading-relaxed tracking-widest text-muted">{subtitle}</p> : null}

          {/* One per person and no sizes: nothing to choose, so no controls. */}
          <div className={`mt-6 flex-wrap items-center gap-4 border-t border-line pt-6 ${main.variants.length === 0 && main.maxPerOrder <= 1 ? "hidden" : "flex"}`}>
            {main.variants.length > 0 ? (
              <Select
                variant="compact"
                ariaLabel="Size"
                value={mainPick.variantId ?? ""}
                onChange={(v) => setMainPick((p) => ({ ...p, variantId: v }))}
                options={main.variants.map((v) => ({ value: v.id, label: `${v.name}${v.stock <= 0 ? " · sold out" : ""}`, disabled: v.stock <= 0 }))}
              />
            ) : null}
            <Stepper
              value={mainQty}
              max={Math.max(1, cap(main, mainPick.variantId))}
              onChange={(qty) => setMainPick((p) => ({ ...p, qty }))}
              label={mode === "event" ? "Tickets" : "Quantity"}
            />
          </div>

          <dl className="mt-6 flex flex-col gap-3 border-t border-line pt-6 font-sans text-sm">
            {rows.map((r) => (
              <div key={r.key} className="flex justify-between gap-4">
                <dt className="text-fg">{r.text}</dt>
                <dd className="text-fg tabular-nums">{formatMoney(r.amount, currency)}</dd>
              </div>
            ))}
            {mode === "shop" ? (
              <div className="flex justify-between gap-4 text-muted">
                <dt>Delivery</dt>
                <dd className="tabular-nums">{fee > 0 ? formatMoney(fee, currency) : "Free"}</dd>
              </div>
            ) : null}
            <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-dashed border-fg/30 pt-5">
              <dt className="font-mono text-xs uppercase tracking-widest text-muted">Total</dt>
              <dd className="font-display text-4xl leading-none tracking-tight text-fg tabular-nums">
                {formatMoney(total, currency)}
              </dd>
            </div>
            {converted ? (
              <p className="text-right font-sans text-sm text-fg/65">
                <Approx amountMinor={total} currency={currency} /> at today&apos;s rate, rounded up. You pay in naira.
              </p>
            ) : null}
            {payFee ? (
              <p className="text-right font-sans text-sm leading-relaxed text-fg/65">
                Paystack adds its processing fee on the pay page: about{" "}
                <span className="whitespace-nowrap text-fg">{formatMoney(Math.ceil(payFee / 100) * 100, currency)}</span> with a
                Nigerian card or transfer.
              </p>
            ) : null}
          </dl>
        </div>
        <div className="mt-8 hidden lg:block">{trust}</div>
      </aside>
    </form>
  );
}
