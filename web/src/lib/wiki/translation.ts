// Wiki auf Englisch (0051): gespeicherte Übersetzungen lesen. Übersetzt wird auf dem Server von
// deploy/wiki_uebersetzen.py (Python, alle 15 Minuten). Verbindlich ist immer die deutsche Fassung.
// Eine Übersetzung gilt nur, solange ihre Prüfsumme zur deutschen Seite passt (sonst: Deutsch zeigen).
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

// dieselbe Prüfsumme wie page_source_hash() in der Datenbank: md5(Titel + Zeilenumbruch + Text)
export const sourceHash = (title: string, content: string) => createHash("md5").update(`${title}\n${content}`, "utf8").digest("hex");

export type PageTranslation = { title: string; content_md: string; current: boolean; translated_at: string };

export async function getTranslation(page: { id: string; title: string; content_md: string }, locale: string): Promise<PageTranslation | null> {
  if (locale !== "en") return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("page_translations")
    .select("title, content_md, source_hash, translated_at")
    .eq("page_id", page.id)
    .eq("lang", "en")
    .maybeSingle();
  if (!data) return null;
  return { title: data.title, content_md: data.content_md, translated_at: data.translated_at, current: data.source_hash === sourceHash(page.title, page.content_md) };
}

// Englische Titel für Menü und Brotkrumen (auch veraltete Übersetzungen – ein Titel ändert sich selten)
export async function withEnglishTitles<T extends { id: string; title: string }>(pages: T[], locale: string): Promise<T[]> {
  if (locale !== "en" || pages.length === 0) return pages;
  const supabase = await createClient();
  const { data } = await supabase.from("page_translations").select("page_id, title").eq("lang", "en");
  const titles = new Map((data ?? []).map((r) => [r.page_id as string, r.title as string]));
  return pages.map((p) => (titles.has(p.id) ? { ...p, title: titles.get(p.id)! } : p));
}
