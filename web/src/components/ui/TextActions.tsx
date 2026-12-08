"use client";
// "Kopieren" and "Übersetzen" under a ticket description or comment (Caleb 08.12.2026).
// The translation runs ON THIS DEVICE with the browser's built-in translator (Chrome 138+ "Translator API"):
// the text never leaves the computer – no AI provider, no website. Tickets can contain customer data, so nothing
// is sent anywhere. Where the browser has no translator, the button says so and "Kopieren" remains.
import { useState } from "react";
import { Check, Copy, Languages, X } from "lucide-react";

type Labels = { copy: string; copied: string; translate: string; translating: string; hide: string; note: string; unavailable: string; failed: string };
type TranslatorLike = { translate: (t: string) => Promise<string> };
type TranslatorApi = {
  availability: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<TranslatorLike>;
};

export function TextActions({ text, target, labels }: { text: string; target: "de" | "en"; labels: Labels }) {
  const [copied, setCopied] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "unavailable" | "failed">("idle");
  const [result, setResult] = useState("");
  const source = target === "en" ? "de" : "en";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked – nothing to do */
    }
  };

  const translate = async () => {
    const api = (globalThis as unknown as { Translator?: TranslatorApi }).Translator;
    if (!api) return setState("unavailable");
    setState("busy");
    try {
      const pair = { sourceLanguage: source, targetLanguage: target };
      if ((await api.availability(pair)) === "unavailable") return setState("unavailable");
      const tr = await api.create(pair); // may download the language pack once (inside the browser)
      // paragraph by paragraph keeps line breaks and lists
      const parts = await Promise.all(text.split(/\n/).map((l) => (l.trim() ? tr.translate(l) : Promise.resolve(""))));
      setResult(parts.join("\n"));
      setState("done");
    } catch {
      setState("failed");
    }
  };

  const btn = "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200";
  return (
    <div className="mt-1 space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" onClick={copy} className={btn}>
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />} {copied ? labels.copied : labels.copy}
        </button>
        {state === "done" ? (
          <button type="button" onClick={() => setState("idle")} className={btn}>
            <X className="h-3.5 w-3.5" aria-hidden /> {labels.hide}
          </button>
        ) : (
          <button type="button" onClick={translate} disabled={state === "busy"} className={btn}>
            <Languages className="h-3.5 w-3.5" aria-hidden /> {state === "busy" ? labels.translating : labels.translate}
          </button>
        )}
        {state === "unavailable" && <span className="text-xs text-neutral-500">{labels.unavailable}</span>}
        {state === "failed" && <span className="text-xs text-red-700 dark:text-red-400">{labels.failed}</span>}
      </div>
      {state === "done" && (
        <div className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm dark:border-sky-900 dark:bg-sky-950/40">
          <p className="whitespace-pre-wrap">{result}</p>
          <p className="mt-2 text-xs text-sky-900/70 dark:text-sky-200/70">{labels.note}</p>
        </div>
      )}
    </div>
  );
}
