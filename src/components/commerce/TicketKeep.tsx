"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";

/**
 * "Save as lock screen": fetches the wallpaper picture of this ticket and
 * hands it to the phone's share sheet (Save Image), or downloads it where
 * sharing files is not supported. A plain link would open the picture in a
 * new tab on iPhone and leave the buyer to work out the rest.
 */
export function SaveWallpaper({ src, className = "" }: { src: string; className?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "saved" | "failed">("idle");
  const save = async () => {
    setState("busy");
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const file = new File([blob], "iphe-ticket-lock-screen.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setState("idle");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
      setState("saved");
    } catch (err) {
      // AbortError: they closed the share sheet. Nothing went wrong.
      setState((err as Error).name === "AbortError" ? "idle" : "failed");
    }
    window.setTimeout(() => setState("idle"), 4000);
  };
  return (
    <button type="button" onClick={save} disabled={state === "busy"} data-cursor="hover" className={className}>
      <Smartphone size={15} strokeWidth={1.5} />
      <span aria-live="polite">
        {state === "busy" ? "Making it" : state === "saved" ? "Saved to downloads" : state === "failed" ? "Couldn't. Try again" : "Lock screen"}
      </span>
    </button>
  );
}
