"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { Plus, X } from "lucide-react";
import { saveDeliveryAction, type AdminFormState } from "@/app/admin/actions";
import { FormMessage, SaveButton } from "./FormBits";
import { btnGhost, input } from "./ui";

type Row = { key: string; country: string; fee: string };

export default function DeliveryForm({
  zones,
  currency,
}: {
  zones: { country: string; fee: string }[];
  currency: string;
}) {
  const [state, action] = useFormState<AdminFormState, FormData>(saveDeliveryAction, {});
  const [rows, setRows] = useState<Row[]>(zones.map((z, i) => ({ key: `z${i}`, ...z })));
  const set = (key: string, patch: Partial<Row>) =>
    setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="delivery" value={JSON.stringify(rows.map(({ country, fee }) => ({ country, fee })))} />
      {rows.length === 0 ? (
        <p className="font-sans text-sm text-muted">No countries yet, so nobody can order from the shop.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[90px_1fr_48px] gap-2">
              <input
                aria-label="Country code"
                value={r.country}
                onChange={(e) => set(r.key, { country: e.target.value.toUpperCase().slice(0, 2) })}
                placeholder="NG"
                autoCapitalize="characters"
                className={input}
              />
              <input
                aria-label={`Delivery fee for ${r.country || "this country"} in ${currency}`}
                value={r.fee}
                onChange={(e) => set(r.key, { fee: e.target.value })}
                inputMode="decimal"
                placeholder={`Fee in ${currency}`}
                className={input}
              />
              <button
                type="button"
                aria-label={`Remove ${r.country || "row"}`}
                onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}
                className="flex items-center justify-center border border-line text-muted hover:text-fg"
              >
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setRows((r) => [...r, { key: `n${Date.now()}`, country: "", fee: "" }])}
          className={btnGhost}
        >
          <Plus size={14} /> Add a country
        </button>
        <SaveButton>Save delivery</SaveButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
