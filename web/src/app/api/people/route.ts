// Kolleg:innen für die Karten im KI-Chat (Prüfer:in, Beteiligte, für wen) – Bug 30.11.2026:
// Als Server-Aktion stand das Laden in derselben Warteschlange wie „Anlegen“. Hing es, blieb die Auswahl
// leer („– keine Prüfung –“) und „Wird angelegt …“ lief endlos. Als eigene Abfrage hängt nichts mehr daran.
// Antwort: { me, people: [{ id, name, isTest, isPlaceholder }] } – ohne Platzhalter-Konten.
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/shell/viewer";
import { getPeople } from "@/lib/tickets/people";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const viewer = await getViewer();
    if (!viewer) return NextResponse.json({ me: "", people: [] }, { status: 401 });
    const people = (await getPeople(viewer)).filter((p) => !p.isPlaceholder);
    return NextResponse.json({ me: viewer.id, people }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[KI-Chat] Personen:", e);
    return NextResponse.json({ me: "", people: [] }, { status: 503 });
  }
}
