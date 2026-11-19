---
titel: "Dokumentationsregeln"
pfad: "/wiki/ueberblick/dokumentationsregeln"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 5
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Dokumentationsregeln
Ziel: Jemand Neues kann das Projekt verstehen und weiterführen, **ohne zu fragen**.

## Wo lebt die Dokumentation?
```mermaid
flowchart LR
  E["Entwicklung<br/>Doku-Update (doku-updates/*.json)"] -->|npm run doku:sync| W[("Wiki in Supabase<br/>= QUELLE")]
  K["Kolleg:innen<br/>Bearbeiten / Vorschlagen"] --> W
  W -->|npm run wiki:export| G["Git: docs/<br/>Sicherung + Verlauf"]
```
- **Das Wiki in Wich Immobilien Intern ist die Quelle.** Dort wird gelesen und bearbeitet.
- **`docs/` im Repo ist ein automatischer Export** – nicht von Hand bearbeiten, er wird beim nächsten Export überschrieben.
- **Doku-Updates aus der Entwicklung** kommen als Datei in `doku-updates/` (z. B. `2026-11-18.json`) und werden eingespielt mit:
  ```bash
  cd web
  npm run doku:sync
  ```
  Jede Seite läuft über `wiki_doc_sync()`. Im Terminal erscheint pro Seite ein Ergebnis:

| Ergebnis | Bedeutung |
|---|---|
| `neu angelegt` | Seite gab es noch nicht |
| `aktualisiert` | Seite wurde seit dem letzten Doku-Update von niemandem geändert → direkt übernommen |
| `unverändert` | Inhalt war schon aktuell |
| `KONFLIKT – als Vorschlag in „Freigaben“` | Jemand hat die Seite im Wiki geändert → **nichts überschrieben**, das Doku-Update liegt markiert (⚠ Konflikt) in den Freigaben. Dort beide Versionen vergleichen und entscheiden |

## Sicherung nach Git (Export)
Vor jedem Push (mindestens einmal pro Woche):
```bash
cd web
npm run wiki:export
```
Danach in VS Code die geänderten Dateien in `docs/` prüfen, committen, pushen.
Voraussetzung: `SUPABASE_SECRET_KEY` in `web/.env` (nur auf dem Admin-Laptop, siehe [Entwicklungsumgebung einrichten](../entwicklung/einrichtung.md)).
Vertrauliche Bereiche (Geschäftsführung, Finanzen, Personal) werden **nicht** exportiert.

## Wann wird dokumentiert?
**Bei jedem Update** – nicht erst am Ende. Ein Update ist erst fertig, wenn die Doku stimmt.

| Was hat sich geändert? | Wo dokumentieren |
|---|---|
| Jede Code-Änderung | `CHANGELOG.md` – eine Zeile in einfachen Worten |
| Neue Entscheidung (Werkzeug, Vorgehen, Struktur) | [Entscheidungslog](../entscheidungen/entscheidungslog.md) |
| Neue Funktion für Nutzer | passende Seite in der Doku + später Schulungsunterlage |
| Neue Einstellung in einem Dienst (Supabase, Brevo, DNS …) | [Konten und Dienste](../betrieb/konten-und-dienste.md) oder eigene Betriebsseite |
| Neuer Admin-Handgriff | Seite unter **5 Admin** |
| Problem gelöst, das wieder auftreten kann | [Fehlerbehebung](../entwicklung/fehlerbehebung.md) |
| Etwas bleibt offen | [Offene Punkte](../entscheidungen/offene-punkte.md) |

## Wie wird geschrieben?
- **Sprache:** Deutsch. Code, Datei- und Variablennamen bleiben Englisch.
- **Einfach:** kurze Sätze, Schritt für Schritt, Fachbegriffe beim ersten Mal erklären.
- **Neue Seiten** immer aus der [Seitenvorlage](../vorlagen/seitenvorlage.md).
- **Kopfbereich** (`titel`, `bereich`, `zugriff`, `stand`, `autor`) immer ausfüllen und `stand` aktualisieren.
- **Diagramme** als Mermaid (Text) – lassen sich ändern und in Git vergleichen.
- **Bilder** (Screenshots) direkt im Wiki hochladen (📎 im Editor). Der Git-Export legt eine Kopie unter
  `docs/bilder/wiki/` ab.
  **Vorher prüfen:** keine Passwörter, Schlüssel, Kundendaten oder E-Mail-Adressen Dritter im Bild.

## Was NIE in die Doku gehört
- Passwörter, API-Schlüssel, Tokens, SMTP-Schlüssel → nur in den **Passwort-Manager**
- Echte Kundendaten
- Gehälter, Bewerbungsunterlagen, interne CEO-Daten

## Zugriff
Der Kopfbereich `zugriff` steuert später in der Plattform, wer eine Seite sieht:
`alle` · `admin` · `management` · `sales` · `office` – oder einzelne Personen.

