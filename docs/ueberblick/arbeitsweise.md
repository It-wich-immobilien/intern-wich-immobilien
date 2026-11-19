---
titel: "Arbeitsweise: Tickets, Updates, Git"
pfad: "/wiki/ueberblick/arbeitsweise"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-18"
version: 2
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Arbeitsweise: Tickets, Updates, Git
## Tickets in onOffice
Tickets sind **Aufgaben in onOffice** (Modul Aufgaben, Art „To Do“).

| Ebene | Beispiel | Bedeutung |
|---|---|---|
| Großes Ticket | `WICH-1 Dokumentationsplattform` | Ein großes Ziel. Wird erst geschlossen, wenn alle Teilaufgaben erledigt sind |
| Teilaufgabe | `WICH-1.1 Login und Rollen` | Ein Schritt zum Ziel, mit Soll-Aufwand und Deadline |

- **Verantwortung:** Niclas (Abnahme) · **Bearbeiter:** Caleb
- Jede Aufgabe hat: Ziel, Umfang, „Fertig, wenn …“
- Das Projekte-Modul ist nicht freigeschaltet – die Nummerierung hält die Tickets zusammen.

## Updates
Code wird in **Updates** geliefert (z. B. „WICH-1.1 · Update 3b“) – als ZIP-Datei mit allen geänderten Dateien.
- Dateinamen bleiben **immer gleich**; ein Update ersetzt die alten Dateien.
- Versionen und Verlauf speichert **Git**, nicht der Dateiname.
- Ausnahme: **Datenbank-Änderungen** werden nummeriert (`0001_…`, `0002_…`), weil die Reihenfolge zählt.

## Git
```mermaid
gitGraph
  commit id: "Initial commit"
  branch wich-1-dokumentation
  checkout wich-1-dokumentation
  commit id: "1.1 Update 1"
  commit id: "1.1 Update 2"
  commit id: "1.1 Update 3a-3c"
  commit id: "1.2 …"
  checkout main
  merge wich-1-dokumentation id: "nach Abnahme"
```

| Regel | Umsetzung |
|---|---|
| Ein Branch pro großem Ticket | `wich-1-dokumentation` |
| Nach jedem Update: Commit **und** Push | Sicherung auf GitHub, `main` bleibt unberührt |
| Commit-Nachricht | `WICH-1.1 Update 3b: Authenticator-App Pflicht, Dashboard mit Rollen` |
| Merge in `main` | erst wenn das große Ticket getestet **und von Niclas abgenommen** ist |
| Vor jedem Commit | Liste prüfen: **keine** `.env`, kein `node_modules` |
| Vor jedem Push | `npm run wiki:export` (im Ordner `web`) → Wiki-Sicherung in `docs/` mit committen |

Git wird über **VS Code** bedient (Branch unten links, Source Control links).

## Umgebungen
| Umgebung | Datenbank | Daten | Wer ändert |
|---|---|---|---|
| Entwicklung (lokal) | Supabase **wich-dev** | nur Testdaten | Entwicklung |
| Live (später) | Supabase **wich-prod** | echte Daten | nur über freigegebenen `main` |

## Regeln aus der Arbeitsweise von Niclas (Kurzfassung)
- **Selbst machen:** alles, was sich schnell rückgängig machen lässt.
- **Vorher fragen:** echte Kundendaten / onOffice-Änderungen · Geld · Außenwirkung · Prozessänderungen.
- **Vorschläge** immer im Format: Problem · Weg A / B · Empfehlung · Kosten/Zeit (und: geht es ohne Geld?).
- **Geht etwas schief** (Kunden, Daten, Geld): sofort Niclas anrufen.
- **Freitag bis 13 Uhr:** Stand melden – fertig / in Arbeit / wartet / blockiert.
- **Eins nach dem anderen**, jede Änderung dokumentiert, mit Rückweg.

