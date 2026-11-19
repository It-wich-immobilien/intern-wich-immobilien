---
titel: "Systemüberblick"
pfad: "/wiki/architektur/systemueberblick"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 4
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Systemüberblick
## Bausteine
```mermaid
flowchart LR
  U["👤 Mitarbeiter:in<br/>Browser"] -->|HTTPS| APP

  subgraph APP["Next.js-App (web/)"]
    PX["Türsteher<br/>proxy.ts"] --> PG["Seiten<br/>Login, Dashboard, …"]
    PG --> SA["Server-Aktionen<br/>lib/auth/*"]
  end

  SA -->|Anmeldung, Daten| SB[("Supabase wich-dev<br/>Frankfurt (EU)<br/>Auth + Postgres")]
  PX -->|Sitzung prüfen| SB
  SB -->|SMTP| BR["Brevo<br/>E-Mail-Versand"]
  BR -->|Bestätigung, Passwort| U
  DNS["DNS bei ALL-INKL<br/>DKIM + DMARC"] -. erlaubt Versand für<br/>wich-immobilien.de .-> BR

  OR["OpenRouter EU<br/>(ab WICH-1.3)"]:::later
  OO["onOffice API<br/>(Phase 2)"]:::later
  classDef later stroke-dasharray: 5 5,opacity:0.6
```

| Baustein | Aufgabe | Wo |
|---|---|---|
| **Next.js 16** (React, TypeScript, Tailwind) | Wich Immobilien Intern: Seiten, Formulare, Türsteher | `web/` |
| **Supabase** | Anmeldung (Auth), Datenbank (Postgres), Zugriffsregeln | Projekt `wich-dev`, Region Frankfurt |
| **Brevo** | Versendet System-E-Mails (Bestätigung, Passwort) | Absender `it@wich-immobilien.de` |
| **ALL-INKL** | Domain und DNS von `wich-immobilien.de` | KAS → Tools → DNS-Einstellungen |
| **OpenRouter** (später) | KI-Modelle für den Chat, nur EU, keine Datenspeicherung | Business-Plan |
| **Cloudflare** (später) | Hosting von Wich Immobilien Intern unter einer Firmen-Subdomain | – |

## Ordnerstruktur des Repos
```text
intern-wich-immobilien/
├── .nvmrc                    Node-Version (26)
├── README.md                 Kurzüberblick + Start
├── CHANGELOG.md              Alle Updates in einfachen Worten
├── docs/                     Diese Dokumentation
├── supabase/migrations/      Datenbank-Änderungen, nummeriert
└── web/                      Wich Immobilien Intern
    ├── .env                  Schlüssel (nur lokal, nie hochladen)
    ├── next.config.ts        Tailwind-Anbindung, kein Vorab-Rendering
    └── src/
        ├── proxy.ts          Türsteher (läuft vor jeder Seite)
        ├── app/              Seiten (Ordnername = Adresse)
        ├── components/       Bausteine (Formulare, Buttons, …)
        ├── i18n/messages/    Alle Texte: de.json, en.json
        └── lib/              Logik: Supabase-Verbindung, Anmeldung, Wiki
```

## Wiki (WICH-1.2)
- Seiten liegen in der Datenbank (`pages`), nicht als Dateien. `docs/` im Repo ist die Quelle für den ersten Import.
- Anzeige: **Markdown** → formatierte Seite (Tabellen, Code, Links) mit `react-markdown`; **Mermaid**-Blöcke werden im Browser als Diagramm gezeichnet.
- Roh-HTML in Seiten wird **nicht** ausgeführt (Schutz vor eingeschleustem Code).
- Seitenbaum links, Brotkrumen oben, „Zuletzt geändert“ und „Sichtbar für“ im Kopf jeder Seite.
- **Editor:** BlockNote (Block-Editor wie Notion/Confluence), speichert Markdown + Editor-Format. Eigene Liste der Code-Sprachen inkl. **Mermaid** – sonst gingen Diagramme beim Bearbeiten verloren.
- **Bearbeiten mit Freigabe:** Admins direkt; alle anderen über Vorschläge (siehe [Wiki benutzen](../ueberblick/wiki-benutzen.md)).
- **Dateien:** Bilder und PDFs in **Supabase Storage** (privat, EU), Auslieferung über `/wiki/datei/…` mit den Rechten der Seite.
- **Zeichnungen:** **Excalidraw** (Open Source) als Zeichenfläche im Editor; gespeichert als Bild + Zeichnungsdaten.
  Schriften kommen vom eigenen Server (`public/excalidraw/fonts`, beim `npm install` kopiert) – kein fremdes CDN (DSGVO).

## Sprachen (Deutsch / Englisch)
- Alle Texte stehen in `web/src/i18n/messages/de.json` und `en.json` – **nie direkt im Code**.
- Die Wahl wird im Cookie `lang` gespeichert; Standard ist Deutsch.
- Fehlt ein Text auf Englisch, schlägt der Build fehl (Absicht: keine leeren Buttons).

