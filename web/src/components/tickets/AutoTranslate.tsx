"use client";
// English screen: the checklist is translated right away with the translator built into the browser
// (nothing goes to the AI, also fine for confidential tickets – Caleb 16.12.). Only elements marked data-tr.
// While it works, only "Translating …" shows (no German flashing first). If the browser cannot translate
// without a download, the German stays and the "Translate" button below does it by hand.
import { useEffect, useRef, useState } from "react";

type TranslatorLike = { translate: (t: string) => Promise<string> };
type TranslatorApi = {
  availability: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (o: { sourceLanguage: string; targetLanguage: string }) => Promise<TranslatorLike>;
};

export function AutoTranslate({ active, busyLabel, fallback, className, children }: {
  active: boolean; busyLabel: string; fallback?: React.ReactNode; className?: string; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"busy" | "done" | "off">(active ? "busy" : "off");
  useEffect(() => {
    if (!active) return;
    let live = true;
    const stop = window.setTimeout(() => live && setState((s) => (s === "busy" ? "off" : s)), 4000);
    (async () => {
      try {
        const api = (globalThis as unknown as { Translator?: TranslatorApi }).Translator;
        const pair = { sourceLanguage: "de", targetLanguage: "en" };
        if (!api || (await api.availability(pair)) !== "available") throw new Error("not available");
        const tr = await api.create(pair);
        const els = [...(ref.current?.querySelectorAll<HTMLElement>("[data-tr]") ?? [])];
        const out = await Promise.all(els.map((e) => (e.textContent?.trim() ? tr.translate(e.textContent) : Promise.resolve(e.textContent ?? ""))));
        if (!live) return;
        els.forEach((e, i) => (e.textContent = out[i]));
        setState("done");
      } catch {
        if (live) setState("off");
      }
    })();
    return () => {
      live = false;
      window.clearTimeout(stop);
    };
  }, [active]);
  return (
    <div ref={ref} aria-busy={state === "busy"} style={className ? { display: "contents" } : undefined}>
      {state === "busy" && <p className="text-sm text-neutral-500">{busyLabel}</p>}
      <div className={className} style={state === "busy" ? { display: "none" } : undefined}>{children}</div>
      {state === "off" && fallback}
    </div>
  );
}
