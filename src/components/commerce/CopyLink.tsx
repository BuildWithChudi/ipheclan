"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

/** Copies this page's address, so a buyer can keep or send themselves the link. */
export default function CopyLink({ className = "", label = "Copy link" }: { className?: string; label?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setDone(true);
      window.setTimeout(() => setDone(false), 2200);
    } catch {
      // Clipboard blocked: the address bar still has it.
    }
  };
  return (
    <button type="button" onClick={copy} data-cursor="hover" className={className}>
      {done ? <Check size={15} strokeWidth={1.8} className="text-accent" /> : <Link2 size={15} strokeWidth={1.5} />}
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}
