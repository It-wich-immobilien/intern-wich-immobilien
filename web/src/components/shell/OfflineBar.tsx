"use client";
// Shown at the top when the server couldn't reach Supabase (bad internet). Nobody is logged out:
// menu and chat stay; "Neu laden" tries again (also automatically when the internet is back).
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WifiOff } from "lucide-react";

export function OfflineBar({ t }: { t: { text: string; reload: string } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    const back = () => start(() => router.refresh());
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [router]);
  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-100 px-4 py-2 text-sm text-amber-900 md:px-6">
      <p className="flex items-center gap-2"><WifiOff className="h-4 w-4 shrink-0" aria-hidden /> {t.text}</p>
      <button
        type="button"
        onClick={() => start(() => router.refresh())}
        disabled={pending}
        className="rounded-md border border-amber-800/40 px-3 py-1 text-xs font-medium hover:bg-amber-300/40 disabled:opacity-60"
      >
        {pending ? "…" : t.reload}
      </button>
    </div>
  );
}

// Remembers name + roles in this browser (cookie), only to draw the menu while the connection is bad.
// Not a login: every page and the database still check the real login.
export function RememberViewer({ value }: { value: string }) {
  useEffect(() => {
    document.cookie = `viewer_hint=${encodeURIComponent(value)}; path=/; max-age=2592000; samesite=lax`;
  }, [value]);
  return null;
}
