"use client";
// The number on the app icon (home screen, WICH-26.1, Niclas 18.12.): what is "bei mir" right now.
// Set when a page loads; the service worker sets it too when a phone message arrives (sw.js).
import { useEffect } from "react";

export function AppBadge({ count }: { count: number }) {
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    try {
      if (count > 0) nav.setAppBadge?.(count)?.catch(() => {});
      else nav.clearAppBadge?.()?.catch(() => {});
    } catch {
      // not supported on this device: nothing to do
    }
  }, [count]);
  return null;
}
