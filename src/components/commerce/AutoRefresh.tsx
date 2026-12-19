"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-fetches the current page's server data on an interval. Renders nothing. */
export default function AutoRefresh({ everyMs = 3000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => clearInterval(id);
  }, [router, everyMs]);
  return null;
}
