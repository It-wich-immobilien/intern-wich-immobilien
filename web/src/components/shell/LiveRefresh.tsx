"use client";
// Glocke live (Wunsch Caleb, 02.12.2026): fragt alle 30 Sekunden, ob neue Benachrichtigungen da sind.
// Ändert sich die Zahl, wird die Seite neu aufgebaut (Glocke und Inhalt), ohne dass man selbst neu laden muss.
// Nur solange der Tab sichtbar ist – im Hintergrund wird nicht gefragt.
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export function LiveRefresh({ unread }: { unread: number }) {
  const router = useRouter();
  const last = useRef(unread);
  last.current = unread;

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!res.ok) return;
        const { unread: now } = (await res.json()) as { unread: number };
        if (now !== last.current) {
          last.current = now;
          router.refresh();
        }
      } catch {
        /* offline – nächster Versuch in 30 Sekunden */
      }
    };
    const id = window.setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);

  return null;
}
