"use client";
// Pop-up notifications (Caleb, 02.12.2026): when something new arrives (e.g. "Bitte freigeben"), a wide bar
// appears at the bottom of every page (it was too small on the right). Clicking opens the target and marks the
// notification as read. Checks every 15 seconds (only while the tab is visible); bell and page are refreshed too.
// Bars disappear after 20 seconds or with the X.
// Since 03.12.2026 (WICH-16.4): a short chime plays for new notifications; on/off with the speaker button
// (here and on the notifications page), stored per browser.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, X } from "lucide-react";
import { playChime, unlockAudio } from "@/lib/notify/sound";
import { SoundToggle } from "@/components/shell/SoundToggle";

type Item = { id: string; kind: string; title: string; created_at: string; href: string };

export function NotificationToasts({
  unread,
  kinds,
  closeLabel,
  openLabel = "Öffnen",
  soundOnLabel = "Ton an",
  soundOffLabel = "Ton aus",
}: {
  unread: number;
  kinds: Record<string, string>;
  closeLabel: string;
  openLabel?: string;
  soundOnLabel?: string;
  soundOffLabel?: string;
}) {
  const router = useRouter();
  const [toasts, setToasts] = useState<Item[]>([]);
  const since = useRef(new Date().toISOString()); // only what is new since the app was opened
  const lastUnread = useRef(unread);
  lastUnread.current = unread;

  const dismiss = useCallback((id: string) => setToasts((all) => all.filter((x) => x.id !== id)), []);

  useEffect(() => unlockAudio(), []); // browsers allow sound only after a first click or key press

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
          playChime(); // once per check, even if several notifications came at the same time
          data.items.forEach((n) => window.setTimeout(() => dismiss(n.id), 20_000));
        }
        if (data.unread !== lastUnread.current) {
          lastUnread.current = data.unread;
          router.refresh(); // rebuild bell and current page
        }
      } catch {
        /* offline – next try in 15 seconds */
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
          <SoundToggle onLabel={soundOnLabel} offLabel={soundOffLabel} />
          <button type="button" onClick={() => dismiss(n.id)} aria-label={closeLabel} className="shrink-0 rounded p-1.5 text-neutral-400 hover:text-neutral-700">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
