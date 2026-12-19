"use client";

import { useState } from "react";
import { Download, Share2 } from "lucide-react";
import Magnetic from "@/components/Magnetic";

/**
 * Shows the story-sized share card and offers it to the phone's share sheet
 * (Instagram, WhatsApp, TikTok...). Where files can't be shared, it downloads.
 */
export default function ShareCard({ src, eventTitle }: { src: string; eventTitle: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const share = async () => {
    setBusy(true);
    setNote("");
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], "iphe-clan-im-in.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: eventTitle });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(url);
        setNote("Saved. Add it to your story from your photos.");
      }
    } catch (err) {
      // AbortError = they closed the share sheet. Not a problem.
      if ((err as Error).name !== "AbortError") setNote("Couldn't share that. Press and hold the image to save it.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-center gap-10 sm:grid-cols-[minmax(0,260px)_1fr] sm:gap-14">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`Share card: I'm in. ${eventTitle}.`}
        width={1080}
        height={1920}
        loading="lazy"
        className="aspect-[9/16] w-full max-w-[260px] border border-line bg-line object-cover"
      />
      <div>
        <h2 className="font-display uppercase leading-[0.9] tracking-tight text-fg" style={{ fontSize: "clamp(2.5rem, 6vw, 4.5rem)" }}>
          Tell the Clan
        </h2>
        <p className="mt-5 max-w-sm font-sans text-base text-muted sm:text-lg">
          Post this, not your ticket. It&apos;s sized for stories and has no QR
          code on it, so it&apos;s safe to share.
        </p>
        <div className="mt-8">
          <Magnetic radius={100} strength={0.3}>
            <button
              type="button"
              onClick={share}
              disabled={busy}
              data-cursor="hover"
              className="inline-flex min-h-[52px] items-center justify-center gap-3 rounded-full border border-fg/80 px-7 py-3.5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg disabled:opacity-60"
            >
              <Share2 size={14} strokeWidth={1.5} className="sm:hidden" />
              <Download size={14} strokeWidth={1.5} className="hidden sm:block" />
              {busy ? "One moment" : "Share to your story"}
            </button>
          </Magnetic>
        </div>
        <p className="mt-4 min-h-5 font-sans text-sm text-muted" role="status">
          {note}
        </p>
      </div>
    </div>
  );
}
