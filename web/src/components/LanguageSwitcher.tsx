"use client";
// DE | EN buttons in the header. Saves the choice in a cookie,
// then asks the server to re-render the page in the new language.
import { useRouter } from "next/navigation";
import { LOCALES, LOCALE_COOKIE, type Locale } from "@/i18n/config";
import { LOCALE_EVENT } from "@/components/ui/GermanHint";

export function LanguageSwitcher({ current, label }: { current: Locale; label: string }) {
  const router = useRouter();

  function choose(locale: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event(LOCALE_EVENT)); // „Bitte auf Deutsch schreiben“ sofort ein- oder ausblenden
    router.refresh();
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex overflow-hidden rounded-md border border-neutral-300 text-sm"
    >
      {LOCALES.map((locale) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            type="button"
            onClick={() => choose(locale)}
            aria-pressed={active}
            className={
              "px-3 py-1 font-medium uppercase transition-colors " +
              (active ? "bg-neutral-900 text-white" : "bg-white text-neutral-600 hover:bg-neutral-100")
            }
          >
            {locale}
          </button>
        );
      })}
    </div>
  );
}
