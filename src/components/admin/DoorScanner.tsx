"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Search } from "lucide-react";
import { checkInAction, searchGuestsAction } from "@/app/admin/actions";
import { formatTicketCode, normalizeTicketCode } from "@/lib/commerce/codes";
import { formatDateTime } from "@/lib/commerce/format";
import type { CheckInResult, Guest } from "@/lib/commerce/types";
import { btnGhost, btnPrimary, input, label } from "./ui";

type Verdict =
  | { kind: "ok" | "already" | "void" | "not_found"; result: CheckInResult }
  | { kind: "not_ours" }
  | { kind: "error" };

const SAME_CODE_MS = 4000;

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // not supported: fine
  }
};

/**
 * The door. Point the phone at a ticket's QR code; it checks the ticket in and
 * says, in one glance, whether to let them through. Typing a name or code
 * works when the camera can't (cracked screen, dead phone, bad light).
 */
export default function DoorScanner({ initialIn, total }: { initialIn: number; total: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastRef = useRef({ code: "", at: 0 });
  const busyRef = useRef(false);

  const [camera, setCamera] = useState<"off" | "starting" | "on" | "blocked" | "unsupported">("off");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [inCount, setInCount] = useState(initialIn);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Guest[] | null>(null);
  const [searching, setSearching] = useState(false);

  const submit = useCallback(async (raw: string) => {
    if (busyRef.current) return;
    const code = normalizeTicketCode(raw);
    if (!code) {
      setVerdict({ kind: "not_ours" });
      buzz([80, 60, 80]);
      return;
    }
    busyRef.current = true;
    try {
      const result = await checkInAction(code);
      setVerdict({ kind: result.result, result });
      if (result.result === "ok") {
        setInCount((n) => n + 1);
        buzz(120);
      } else {
        buzz([80, 60, 80, 60, 80]);
      }
    } catch {
      setVerdict({ kind: "error" });
    } finally {
      busyRef.current = false;
    }
  }, []);

  // Camera + decode loop.
  useEffect(() => {
    if (camera !== "starting" && camera !== "on") return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    let wakeLock: { release: () => Promise<void> } | null = null;

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamera("unsupported");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
      } catch {
        setCamera("blocked");
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play().catch(() => {});
      setCamera("on");

      // Keep the screen awake while scanning, where the browser allows it.
      try {
        wakeLock = await (
          navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }
        ).wakeLock?.request("screen") ?? null;
      } catch {
        wakeLock = null;
      }

      const { default: jsQR } = await import("jsqr");
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

      const scan = () => {
        if (stopped) return;
        if (video.readyState >= 2 && !busyRef.current && document.visibilityState === "visible") {
          // Read the centre square, scaled down: plenty for a QR, cheap to decode.
          const side = Math.min(video.videoWidth, video.videoHeight);
          const size = Math.min(side, 520);
          canvas.width = size;
          canvas.height = size;
          ctx.drawImage(
            video,
            (video.videoWidth - side) / 2,
            (video.videoHeight - side) / 2,
            side,
            side,
            0,
            0,
            size,
            size
          );
          const found = jsQR(ctx.getImageData(0, 0, size, size).data, size, size, {
            inversionAttempts: "dontInvert",
          });
          if (found?.data) {
            const now = Date.now();
            const same = found.data === lastRef.current.code && now - lastRef.current.at < SAME_CODE_MS;
            if (!same) {
              lastRef.current = { code: found.data, at: now };
              void submit(found.data);
            } else {
              lastRef.current.at = now; // still in frame: keep ignoring it
            }
          }
        }
        timer = window.setTimeout(scan, 180);
      };
      scan();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      void wakeLock?.release().catch(() => {});
    };
    // "starting" -> "on" must not restart the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera === "off" || camera === "blocked" || camera === "unsupported", submit]);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const asCode = normalizeTicketCode(query);
    if (asCode) {
      await submit(asCode);
      return;
    }
    setSearching(true);
    try {
      setMatches(await searchGuestsAction(query));
    } finally {
      setSearching(false);
    }
  };

  const checkInGuest = async (g: Guest) => {
    await submit(g.ticketCode);
    setMatches((list) => list?.map((x) => (x.ticketCode === g.ticketCode ? { ...x, checkedInAt: new Date().toISOString() } : x)) ?? null);
  };

  const live = camera === "starting" || camera === "on";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-display text-5xl uppercase leading-none tracking-tight text-fg">Door</h1>
        <p className="font-mono text-xs uppercase tracking-widest text-muted" aria-live="polite">
          <span className="font-display text-3xl tracking-tight text-fg">{inCount}</span> / {total} in
        </p>
      </div>

      <VerdictPanel verdict={verdict} onClear={() => setVerdict(null)} />

      <div className="relative aspect-square w-full overflow-hidden border border-line bg-black sm:mx-auto sm:max-w-md">
        <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${live ? "" : "hidden"}`} />
        <canvas ref={canvasRef} className="hidden" />
        {live ? (
          <div aria-hidden className="pointer-events-none absolute inset-[14%] border-2 border-fg/70" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-5 p-8 text-center">
            {camera === "blocked" || camera === "unsupported" ? (
              <>
                <CameraOff size={28} className="text-muted" />
                <p className="font-sans text-sm text-muted">
                  {camera === "blocked"
                    ? "The camera is blocked. Allow it for this site in your browser settings, reload, and try again. Until then, search by name below."
                    : "This browser can't open the camera here (it needs a secure https page). Search by name below."}
                </p>
              </>
            ) : (
              <Camera size={28} className="text-muted" />
            )}
            <button type="button" onClick={() => setCamera("starting")} className={btnPrimary}>
              {camera === "off" ? "Start scanning" : "Try the camera again"}
            </button>
          </div>
        )}
      </div>
      {live ? (
        <div className="flex justify-center">
          <button type="button" onClick={() => setCamera("off")} className={btnGhost}>
            Stop camera
          </button>
        </div>
      ) : null}

      <form onSubmit={search} className="flex flex-col gap-2 border-t border-line pt-6">
        <label htmlFor="door-q" className={label}>
          No QR? Find them by name, phone, email or code
        </label>
        <div className="flex gap-2">
          <input
            id="door-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or ticket code"
            autoComplete="off"
            className={input}
          />
          <button type="submit" disabled={searching} aria-label="Search" className={`${btnGhost} shrink-0 px-5`}>
            <Search size={16} />
          </button>
        </div>
      </form>

      {matches ? (
        matches.length === 0 ? (
          <p className="font-sans text-sm text-muted">Nobody on the guest list matches that.</p>
        ) : (
          <ul className="flex flex-col border-t border-line">
            {matches.map((g) => (
              <li key={g.ticketCode} className="flex items-center justify-between gap-4 border-b border-line py-4">
                <div className="min-w-0">
                  <p className="truncate font-sans text-base text-fg">{g.holderName}</p>
                  <p className="mt-1 truncate font-mono text-xs tracking-widest text-muted">
                    {formatTicketCode(g.ticketCode)}
                    {g.status === "void" ? " · REFUNDED" : g.checkedInAt ? ` · IN ${formatDateTime(g.checkedInAt)}` : ""}
                  </p>
                </div>
                {g.status === "valid" && !g.checkedInAt ? (
                  <button type="button" onClick={() => checkInGuest(g)} className={`${btnPrimary} shrink-0`}>
                    Check in
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}

function VerdictPanel({ verdict, onClear }: { verdict: Verdict | null; onClear: () => void }) {
  if (!verdict) {
    return (
      <div className="flex min-h-[9.5rem] items-center justify-center border border-dashed border-line p-5 text-center" role="status">
        <p className="font-mono text-xs uppercase tracking-widest text-muted">Ready. Scan a ticket.</p>
      </div>
    );
  }

  const ticket = "result" in verdict ? verdict.result.ticket : null;
  const good = verdict.kind === "ok";
  const first = (ticket?.holderName.trim().split(/\s+/)[0] ?? "").slice(0, 18);
  const heading = {
    ok: "Let them in",
    already: "Already used",
    void: "Refunded · Not valid",
    not_found: "Not a valid ticket",
    not_ours: "Not an Iphe ticket",
    error: "Couldn't check. Try again.",
  }[verdict.kind];

  return (
    <div
      role="alert"
      className={`flex min-h-[9.5rem] flex-col justify-between gap-4 p-5 ${good ? "bg-accent text-ink" : "bg-danger text-white"}`}
    >
      <div>
        {/* A good scan greets the guest by first name, big enough to read
            out loud. The instruction to the scanner sits under it. */}
        <p className="break-words font-display text-5xl uppercase leading-none tracking-tight">
          {good && first ? `Welcome, ${first}.` : heading}
        </p>
        {ticket ? (
          <p className="mt-3 font-sans text-xl font-semibold">
            {good && first ? `${heading} · ` : ""}
            {ticket.holderName}
          </p>
        ) : null}
        {verdict.kind === "already" && ticket?.checkedInAt ? (
          <p className="mt-1 font-sans text-base">
            Checked in at {formatDateTime(ticket.checkedInAt, ticket.event.timezone)}
            {ticket.checkedInBy ? ` by ${ticket.checkedInBy}` : ""}. Don&apos;t let this one through twice.
          </p>
        ) : null}
        {good && ticket?.addOns ? (
          <p className="mt-2 border-t border-bg/30 pt-2 font-sans text-base font-semibold">Hand over: {ticket.addOns}</p>
        ) : null}
        {ticket ? (
          <p className="mt-2 font-mono text-xs uppercase tracking-widest opacity-80">
            {ticket.productName} · {formatTicketCode(ticket.code)}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onClear}
        className="self-start rounded-full border border-bg/60 px-5 py-2.5 font-mono text-xs uppercase tracking-widest"
      >
        Next
      </button>
    </div>
  );
}
