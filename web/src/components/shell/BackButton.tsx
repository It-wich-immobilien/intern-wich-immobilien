"use client";
// "Back" in the top bar (Caleb 09.12.2026): the installed app (manifest display "standalone") has no browser back
// button. Goes back one step inside Wich Intern; if the page was opened directly (link, notification, new window),
// it goes to the parent page instead of leaving the app. Hidden on the dashboard.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

const KEY = "wi-nav-steps"; // in-app navigations of this tab (sessionStorage: per tab, gone when it closes)

export function BackButton({ label }: { label: string }) {
  const pathname = usePathname();
  const router = useRouter();

  // count page changes inside the app; the first page of a tab does not count
  useEffect(() => {
    try {
      const seen = sessionStorage.getItem(`${KEY}-last`);
      if (seen !== null && seen !== pathname) sessionStorage.setItem(KEY, String(Number(sessionStorage.getItem(KEY) ?? 0) + 1));
      sessionStorage.setItem(`${KEY}-last`, pathname);
    } catch {
      /* private mode: then "back" always goes to the parent page */
    }
  }, [pathname]);

  if (pathname === "/") return null;

  const zurueck = () => {
    let steps = 0;
    try {
      steps = Number(sessionStorage.getItem(KEY) ?? 0);
    } catch {
      steps = 0;
    }
    if (steps > 0 && window.history.length > 1) {
      try {
        sessionStorage.setItem(KEY, String(steps - 1));
      } catch {
        /* ignore */
      }
      router.back();
      return;
    }
    // opened directly: one level up (/tickets/WICH-7 → /tickets, /marketing → /)
    const parent = pathname.replace(/\/[^/]+\/?$/, "") || "/";
    router.push(parent);
  };

  return (
    <button
      type="button"
      onClick={zurueck}
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
    >
      <ArrowLeft className="h-5 w-5" aria-hidden />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
