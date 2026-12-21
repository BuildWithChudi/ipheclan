"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: string; disabled?: boolean };

type Props = {
  options: SelectOption[];
  /** Controlled value. Leave out (and use defaultValue) inside a plain form. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Submitted with the surrounding form under this name. */
  name?: string;
  id?: string;
  ariaLabel?: string;
  invalid?: boolean;
  /** field: full-width form control. pill: small rounded control (currency). compact: fixed-height inline control (sizes). */
  variant?: "field" | "pill" | "compact";
  className?: string;
};

const TRIGGER: Record<NonNullable<Props["variant"]>, string> = {
  field:
    "min-h-[54px] w-full border border-fg/35 bg-bg px-4 font-sans text-base text-fg hover:border-fg/60",
  compact: "h-12 border border-fg/35 bg-bg px-4 font-sans text-base text-fg hover:border-fg/60",
  pill: "min-h-11 rounded-full border border-fg/25 bg-bg px-4 font-mono text-xs uppercase tracking-widest text-fg hover:border-fg/50",
};

/**
 * One dropdown for the whole site.
 *
 * With a mouse it is our own list: it matches the site, shows which option is
 * chosen, and works from the keyboard (arrows, Home/End, type to jump, Enter,
 * Escape). On a touch screen it stays the phone's own picker, because the
 * system wheel or sheet is faster and more familiar under a thumb than any
 * custom list; only the closed control is styled. Without JavaScript it is a
 * normal select, so forms still submit.
 */
export default function Select({
  options,
  value,
  defaultValue,
  onChange,
  name,
  id,
  ariaLabel,
  invalid,
  variant = "field",
  className = "",
}: Props) {
  const auto = useId();
  const listId = `${id ?? auto}-list`;
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value ?? "");
  const current = value ?? inner;
  const [custom, setCustom] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });

  // Mouse users get the custom list; touch keeps the native picker.
  useEffect(() => {
    setCustom(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);

  // If the options change under an uncontrolled value (a form that swaps its
  // choices), fall back to the first one that exists.
  useEffect(() => {
    if (value === undefined && !options.some((o) => o.value === inner)) setInner(options[0]?.value ?? "");
  }, [options, inner, value]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  const choose = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
  };
  const selected = options.find((o) => o.value === current) ?? options[0];
  const tone = invalid ? "!border-danger" : "";
  const focus = "outline-none focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent";
  const width = variant === "field" ? "w-full" : "inline-flex";

  if (!custom) {
    return (
      <span className={`relative ${variant === "field" ? "block" : "inline-flex"} ${className}`}>
        <select
          id={id}
          name={name}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          value={current}
          onChange={(e) => choose(e.target.value)}
          className={`${TRIGGER[variant]} ${tone} appearance-none rounded-none pr-10 transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent ${variant === "pill" ? "!rounded-full" : ""}`}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden size={16} strokeWidth={1.5} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-fg" />
      </span>
    );
  }

  const move = (from: number, step: number) => {
    let i = from;
    for (let n = 0; n < options.length; n++) {
      i = (i + step + options.length) % options.length;
      if (!options[i].disabled) return i;
    }
    return from;
  };
  const openList = () => {
    const rect = button.current?.getBoundingClientRect();
    const room = rect ? window.innerHeight - rect.bottom : 400;
    setUp(room < Math.min(300, options.length * 46 + 16) && (rect?.top ?? 0) > room);
    setActive(Math.max(0, options.findIndex((o) => o.value === current)));
    setOpen(true);
  };
  const pick = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    choose(o.value);
    setOpen(false);
    button.current?.focus();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      if (e.key === "Escape") e.preventDefault();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => move(a, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => move(a, -1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(move(-1, 1));
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(move(0, -1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(active);
    } else if (e.key.length === 1) {
      // Type to jump: letters typed within a second build up a prefix.
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 900 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    }
  };

  return (
    <div ref={root} className={`relative ${width} ${className}`}>
      {name ? <input type="hidden" name={name} value={current} /> : null}
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        data-cursor="hover"
        className={`${TRIGGER[variant]} ${tone} ${focus} inline-flex items-center justify-between gap-3 text-left transition-colors ${open ? "!border-fg" : ""}`}
      >
        <span className="min-w-0 truncate">{selected?.label}</span>
        <ChevronDown
          aria-hidden
          size={16}
          strokeWidth={1.5}
          className={`shrink-0 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className={`select-pop absolute z-50 max-h-72 min-w-full overflow-auto border border-fg/25 bg-surface py-1.5 shadow-[0_18px_50px_-12px_rgb(0_0_0/0.6)] ${
            up ? "bottom-[calc(100%+6px)] origin-bottom" : "top-[calc(100%+6px)] origin-top"
          } ${variant === "field" ? "left-0 right-0" : "left-0"}`}
        >
          {options.map((o, i) => {
            const isSelected = o.value === current;
            return (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={o.disabled || undefined}
                onPointerEnter={() => !o.disabled && setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
                data-cursor={o.disabled ? undefined : "hover"}
                className={`flex min-h-11 items-center justify-between gap-6 whitespace-nowrap px-4 font-sans text-[15px] normal-case tracking-normal ${
                  o.disabled ? "text-muted/60" : isSelected ? "text-fg" : "text-fg/75"
                } ${i === active && !o.disabled ? "bg-fg/[0.08] text-fg" : ""}`}
              >
                <span>{o.label}</span>
                <Check aria-hidden size={15} strokeWidth={2} className={isSelected ? "text-accent opacity-100" : "opacity-0"} />
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
