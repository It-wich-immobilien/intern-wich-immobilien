"use client";
// Pop-up-Benachrichtigungen (Wunsch Caleb, 02.12.2026): Kommt etwas Neues (z. B. „Bitte freigeben“), erscheint
// unten eine breite Leiste über die ganze Seitenbreite (Wunsch Caleb 02.12.2026: rechts war sie zu klein) – auf jeder Seite. Klick öffnet das Ziel und markiert die Benachrichtigung als gelesen.
// Fragt alle 15 Sekunden nach (nur solange der Tab sichtbar ist); Glocke und Seite werden dabei aktualisiert.
// Karten verschwinden nach 20 Sekunden von selbst oder mit dem X.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, X } from "lucide-react";

type Item = { id: string; kind: string; title: string; created_at: string; href: string };

export function NotificationToasts({
  unread,
  kinds,
  closeLabel,
  openLabel = "Öffnen",
}: {
  unread: number;
  kinds: Record<string, string>;
  closeLabel: string;
  openLabel?: string;
}) {
  const router = useRouter();
  const [toasts, setToasts] = useState<Item[]>([]);
  const since = useRef(new Date().toISOString()); // nur was nach dem Öffnen der App neu kommt
  const lastUnread = useRef(unread);
  lastUnread.current = unread;

  const dismiss = useCallback((id: string) => setToasts((all) => all.filter((x) => x.id !== id)), []);

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/notifications/unread?since=${encodeURIComponent(since.current)}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { unread: number; items: Item[] };
        if (data.items.length) {
          since.current = data.items[0].created_at;
          setToasts((all) => [...data.items.filter((n) => !all.some((x) => x.id === n.id)).reverse(), ...all].slice(0, 4));
          data.items.forEach((n) => window.setTimeout(() => dismiss(n.id), 20_000));
        }
        if (data.unread !== lastUnread.current) {
          lastUnread.current = data.unread;
          router.refresh(); // Glocke und aktuelle Seite neu aufbauen
        }
      } catch {
        /* offline – nächster Versuch in 15 Sekunden */
      }
    };
    const id = window.setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, dismiss]);

  const open = (n: Item) => {
    dismiss(n.id);
    fetch("/api/notifications/unread", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: n.id }) }).catch(() => {});
    router.push(n.href);
  };

  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex flex-col gap-2 md:inset-x-6" aria-live="polite">
      {toasts.map((n) => (
        <div
          key={n.id}
          className="pointer-events-auto mx-auto flex w-full max-w-6xl items-center gap-4 rounded-2xl border-2 border-brand/40 bg-white px-5 py-4 shadow-2xl dark:border-brand/60 dark:bg-neutral-900"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand/10">
            <Bell className="h-6 w-6 text-brand" aria-hidden />
          </span>
          <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 text-left">
            <span className="block text-base font-semibold">{kinds[n.kind] ?? n.kind}</span>
            <span className="line-clamp-2 block text-base text-neutral-700 dark:text-neutral-300">{n.title}</span>
          </button>
          <button type="button" onClick={() => open(n)} className="btn btn-primary shrink-0 px-4 py-2">
            {openLabel} <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={() => dismiss(n.id)} aria-label={closeLabel} className="shrink-0 rounded p-1.5 text-neutral-400 hover:text-neutral-700">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
