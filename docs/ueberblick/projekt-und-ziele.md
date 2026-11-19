---
titel: "Projekt und Ziele"
pfad: "/wiki/ueberblick/projekt-und-ziele"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 3
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Projekt und Ziele
## Worum geht es?
**Wich Intern** ist die interne Plattform der Wich Immobilien GmbH. Sie wird schrittweise zum
zentralen Arbeitsort für alle Mitarbeitenden:

1. **Dokumentation und Onboarding** – Firmenwissen an einem Ort, wie ein Firmen-Wiki
2. **KI-Chat** – Fragen stellen und Antworten mit Link zur passenden Seite bekommen
3. **Persönliches Dashboard** – Aufgaben, Termine, Kennzahlen, Morgen-Briefing
4. **KI-Agenten** – erledigen vorbereitende Arbeit, Menschen geben frei
5. **onOffice-Anbindung** – Daten aus dem CRM nutzen, ohne doppelt einzutippen

## Phasen
```mermaid
flowchart LR
  P1["Phase 1<br/>Fundament<br/>Login, Rollen, Doku, KI-Chat"] --> P2["Phase 2<br/>Daten<br/>onOffice-Anbindung"]
  P2 --> P3["Phase 3<br/>Erste Agenten<br/>mit Freigabe durch Menschen"]
  P3 --> P4["Phase 4<br/>Ausbau<br/>Abteilung für Abteilung"]
```

## Aktueller Stand (17.11.2026)
| Ticket | Inhalt | Status |
|---|---|---|
| **WICH-1** | Dokumentationsplattform (großes Ziel, Deadline 18.12.2026) | in Arbeit |
| WICH-1.1 | Login und Rollen | ✅ technisch fertig, Abnahme offen |
| WICH-1.2 | Dokumentationsseiten | in Arbeit – Update 1: Wiki lesen ✅ · Update 2: Bearbeiten mit Freigabe |
| WICH-1.3 | KI-Chat | geplant |
| WICH-1.4 | Anleitung und Abnahme | geplant |

## Grundsätze
- **Datenschutz zuerst:** Echte Kundendaten erst nach Freigabe; Entwicklung nur mit Testdaten.
- **Firmenkonten:** Nur Firmenkonten, Firmengeräte, Firmenzahlung.
- **Mensch entscheidet:** KI bereitet vor, Menschen geben frei – bis sich ein Agent bewährt hat.
- **Deutsch ist Arbeitssprache:** Wich Immobilien Intern ist auf Deutsch, mit Umschalter auf Englisch.
- **Alles dokumentiert:** Jede Änderung wird hier festgehalten (siehe [Dokumentationsregeln](./dokumentationsregeln.md)).

## Beteiligte
| Person | Rolle im Projekt |
|---|---|
| Niclas Wich | Geschäftsführung – Verantwortung, Abnahme, Freigaben |
| Caleb James | IT / Digitalisierung & KI – Planung, Umsetzung, Dokumentation |

