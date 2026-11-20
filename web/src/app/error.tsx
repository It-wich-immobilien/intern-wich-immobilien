"use client";
// Shown instead of a page when it couldn't load – most often because of a bad internet connection.
// The menu and the chat (layout) stay. Tries again automatically when the internet is back.
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WifiOff } from "lucide-react";

const TEXT = {
  de: { title: "Die Seite konnte nicht geladen werden", body: "Meistens ist die Internetverbindung gerade schwach. Du bist weiterhin angemeldet.", retry: "Erneut versuchen" },
  en: { title: "The page couldn't be loaded", body: "Usually the internet connection is weak right now. You are still signed in.", retry: "Try again" },
};

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const t = typeof document !== "undefined" && document.documentElement.lang === "en" ? TEXT.en : TEXT.de;
  const retry = () =>
    start(() => {
      router.refresh();
      reset();
    });
  useEffect(() => {
    console.error(error);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [error]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto mt-10 max-w-lg card p-6 text-center">
      <WifiOff className="mx-auto h-8 w-8 text-amber-600" aria-hidden />
      <h1 className="mt-2 text-lg font-semibold">{t.title}</h1>
      <p className="mt-1 text-sm text-neutral-600">{t.body}</p>
      <button
        type="button"
        onClick={retry}
        disabled={pending}
        className="mt-4 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-60"
      >
        {pending ? "…" : t.retry}
      </button>
    </div>
  );
}
