// WICH-7.3 Der Weg einer Aufgabe – welche Marketing-Aufgaben sich schon starten lassen und wer sie macht.
// Konzept: „WICH-7.3 Der Weg einer Aufgabe – Konzept zur Freigabe“ (01.12.2026). Datenbank: Migration 0049.
//
// Weg: KI arbeitet (writer) → Prüfung (checker, Paula) → Freigabe (Mensch) → Umsetzen (verantwortlich) → Erledigt.
// writer null = ein Mensch liefert den Text, der Weg beginnt bei der Prüfung (Aufgaben 4 und 5).
// Neue Aufgabe startbar machen: hier eintragen (Nummer aus lib/ki-team/marketing.ts) – die Datenbank braucht nichts Neues.
import { MARKETING_TEAM, MARKETING_TASKS } from "./marketing";

export type RouteField = { id: string; label: string; labelEn: string; hint?: string; hintEn?: string; long?: boolean; required?: boolean };
export type RouteConfig = { writer: string | null; checker: string | null; fields: RouteField[] };

export const ROUTE_STEPS = ["ki", "pruefung", "freigabe", "umsetzen", "erledigt"] as const;
export type RouteStep = (typeof ROUTE_STEPS)[number];

// Frage 2 im Konzept: vorerst gibt Niclas alle Marketing-Aufgaben frei (Vorschlag im Startformular, änderbar).
export const DEFAULT_APPROVER_NAME = "Niclas";

export const ROUTES: Record<number, RouteConfig> = {
  1: {
    writer: "theo",
    checker: "paula",
    fields: [
      { id: "ort", label: "Ort", labelEn: "Place", hint: "z. B. Kronach", hintEn: "e.g. Kronach", required: true },
      { id: "sorge", label: "Sorge der Eigentümer", labelEn: "Owners' concern", hint: "z. B. Erbe, Trennung, Umzug ins Alter", hintEn: "e.g. inheritance, separation, moving in old age", required: true },
      { id: "zweck", label: "Wofür", labelEn: "Purpose", hint: "Erstkontakt oder Retargeting", hintEn: "first contact or retargeting" },
      { id: "hinweis", label: "Sonst noch wichtig", labelEn: "Anything else", long: true },
    ],
  },
  4: {
    writer: null,
    checker: "paula",
    fields: [
      { id: "wo", label: "Wo erscheint der Text?", labelEn: "Where will the text appear?", hint: "z. B. Flyer, Website, Anzeige", hintEn: "e.g. flyer, website, ad", required: true },
    ],
  },
  5: {
    writer: null,
    checker: "paula",
    fields: [
      { id: "kanal", label: "Wo läuft die Anzeige?", labelEn: "Where does the ad run?", hint: "z. B. Facebook, Instagram", hintEn: "e.g. Facebook, Instagram", required: true },
      { id: "motiv", label: "Motiv (kurz beschreiben, Bild als Anhang)", labelEn: "Image (describe briefly, attach the picture)", long: true },
    ],
  },
};

export const startable = (nr: number) => Boolean(ROUTES[nr]);

export function routeTask(nr: number) {
  return MARKETING_TASKS.find((x) => x.nr === nr) ?? null;
}

export function agentName(id: string | null) {
  if (!id) return null;
  return MARKETING_TEAM.find((a) => a.id === id)?.name ?? id.charAt(0).toUpperCase() + id.slice(1);
}
