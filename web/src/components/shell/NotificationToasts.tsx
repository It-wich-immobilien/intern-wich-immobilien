"use client";
// Pop-up notifications (Caleb, 02.12.2026): when something new arrives (e.g. "Bitte freigeben"), a wide bar
// appears at the bottom of every page. Since 03.12.2026 (WICH-16.4) a short chime plays for new ones (on/off with
// the speaker button, stored per browser).
// Since 08.12.2026 (0077): a pop-up STAYS – also after reloading the page – until it is closed with the X or opened.
// Closed = never again (stored in the database, so also on other devices). The server decides what is shown
// (unread, not closed, last 3 days); this component only asks every 15 seconds while the tab is visible.
// The chime plays only for pop-ups this browser has not seen yet (remembered locally), not on every reload.
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Bell, X } from "lucide-react";
import { playChime, unlockAudio } from "@/lib/notify/sound";
import { SoundToggle } from "@/components/shell/SoundToggle";

type Item = { id: string; kind: string; title: string; created_at: string; href: string };
const SEEN_KEY = "wi-popups-seen";

function seenIds(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function rememberSeen(ids: string[]) {
  try {
    const all = [...seenIds(), ...ids].slice(-200);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    /* storage blocked – the chime may then play again, nothing else */
  }
}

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
  // Niclas (E-Mail 7, S1): on "Bei mir" the pop-ups cover the answers on the phone → not on these pages
  const onInbox = (usePathname() ?? "").startsWith("/bei-mir");
  const [toasts, setToasts] = useState<Item[]>([]);
  const gone = useRef(new Set<string>()); // closed or opened in this tab – never shown again, even before the server knows
  const lastUnread = useRef(unread);
  lastUnread.current = unread;

  useEffect(() => unlockAudio(), []); // browsers allow sound only after a first click or key press

  const check = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const res = await fetch("/api/notifications/unread", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { unread: number; items: Item[] };
      const items = data.items.filter((n) => !gone.current.has(n.id));
      setToasts(items);
      const seen = seenIds();
      const fresh = items.filter((n) => !seen.has(n.id)).map((n) => n.id);
      if (fresh.length) {
        playChime(); // once per check, even if several arrived together
        rememberSeen(fresh);
      }
      if (data.unread !== lastUnread.current) {
        lastUnread.current = data.unread;
        router.refresh(); // rebuild bell and current page
      }
    } catch {
      /* offline – next try in 15 seconds */
    }
  }, [router]);

  useEffect(() => {
    check(); // at once after loading, so open pop-ups are back right after a reload
    const id = window.setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [check]);

  const post = (id: string, action?: "close") =>
    fetch("/api/notifications/unread", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).catch(() => {});

  const close = (n: Item) => {
    gone.current.add(n.id);
    setToasts((all) => all.filter((x) => x.id !== n.id));
    post(n.id, "close");
  };
  const open = (n: Item) => {
    gone.current.add(n.id);
    setToasts((all) => all.filter((x) => x.id !== n.id));
    post(n.id);
    router.push(n.href);
  };

  if (toasts.length === 0 || onInbox) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex flex-col gap-2 md:inset-x-6" aria-live="polite">
      {toasts.map((n) => (
        <div
          key={n.id}
          className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 border-brand/40 bg-white px-4 py-3 shadow-2xl md:flex-nowrap md:gap-4 md:px-5 md:py-4 dark:border-brand/60 dark:bg-neutral-900"
        >
          {/* phone: icon and text on the first line, the buttons below (the text was one word per line, Caleb 21.12.) */}
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 md:h-11 md:w-11">
            <Bell className="h-6 w-6 text-brand" aria-hidden />
          </span>
          <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 basis-[calc(100%-3rem)] text-left md:basis-auto">
            <span className="block text-base font-semibold">{kinds[n.kind] ?? n.kind}</span>
            <span className="line-clamp-2 block text-base text-neutral-700 dark:text-neutral-300">{n.title}</span>
          </button>
          <button type="button" onClick={() => open(n)} className="btn btn-primary ml-auto shrink-0 px-4 py-2 md:ml-0">
            {openLabel} <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
          <SoundToggle onLabel={soundOnLabel} offLabel={soundOffLabel} />
          <button type="button" onClick={() => close(n)} aria-label={closeLabel} className="shrink-0 rounded p-1.5 text-neutral-400 hover:text-neutral-700">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
