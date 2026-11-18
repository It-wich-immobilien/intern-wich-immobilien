---
titel: Dokumentationsregeln
bereich: 1 Überblick
zugriff: alle
stand: 17.11.2026
autor: Caleb James
---

# Dokumentationsregeln

Ziel: Jemand Neues kann das Projekt verstehen und weiterführen, **ohne zu fragen**.

## Wo lebt die Dokumentation?
**Ab 18.11.2026 ist das Wiki in der App die Quelle.** Seiten werden dort gelesen und bearbeitet.
Der Ordner `docs/` im Repo war die Grundlage für den ersten Import. Updates aus der Entwicklung
werden per SQL eingespielt und überschreiben **nur Seiten, die im Wiki noch niemand bearbeitet hat**.

## Wann wird dokumentiert?
**Bei jedem Update** – nicht erst am Ende. Ein Update ist erst fertig, wenn die Doku stimmt.

| Was hat sich geändert? | Wo dokumentieren |
|---|---|
| Jede Code-Änderung | `CHANGELOG.md` – eine Zeile in einfachen Worten |
| Neue Entscheidung (Werkzeug, Vorgehen, Struktur) | [Entscheidungslog](../06-entscheidungen/entscheidungslog.md) |
| Neue Funktion für Nutzer | passende Seite in der Doku + später Schulungsunterlage |
| Neue Einstellung in einem Dienst (Supabase, Brevo, DNS …) | [Konten und Dienste](../04-betrieb/konten-und-dienste.md) oder eigene Betriebsseite |
| Neuer Admin-Handgriff | Seite unter **5 Admin** |
| Problem gelöst, das wieder auftreten kann | [Fehlerbehebung](../03-entwicklung/fehlerbehebung.md) |
| Etwas bleibt offen | [Offene Punkte](../06-entscheidungen/offene-punkte.md) |

## Wie wird geschrieben?
- **Sprache:** Deutsch. Code, Datei- und Variablennamen bleiben Englisch.
- **Einfach:** kurze Sätze, Schritt für Schritt, Fachbegriffe beim ersten Mal erklären.
- **Neue Seiten** immer aus der [Seitenvorlage](../vorlagen/seitenvorlage.md).
- **Kopfbereich** (`titel`, `bereich`, `zugriff`, `stand`, `autor`) immer ausfüllen und `stand` aktualisieren.
- **Diagramme** als Mermaid (Text) – lassen sich ändern und in Git vergleichen.
- **Bilder** (Screenshots) in `docs/bilder/<bereich>/` ablegen und einbinden:
  `![Beschreibung](../bilder/04-betrieb/brevo-smtp.png)`.
  **Vorher prüfen:** keine Passwörter, Schlüssel, Kundendaten oder E-Mail-Adressen Dritter im Bild.

## Was NIE in die Doku gehört
- Passwörter, API-Schlüssel, Tokens, SMTP-Schlüssel → nur in den **Passwort-Manager**
- Echte Kundendaten
- Gehälter, Bewerbungsunterlagen, interne CEO-Daten

## Zugriff
Der Kopfbereich `zugriff` steuert später in der Plattform, wer eine Seite sieht:
`alle` · `admin` · `management` · `sales` · `office` – oder einzelne Personen.
