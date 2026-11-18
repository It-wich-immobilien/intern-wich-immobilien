# Changelog

## WICH-1.2 Update 4.2 – 2026-11-18
- `web/scripts/env.mjs` (neu): liest `web/.env` selbst (auch mit BOM/Anführungszeichen), akzeptiert alternative Variablennamen, zeigt bei Fehlern nur die **Namen** der gefundenen Variablen (nie Werte) und erkennt, wenn versehentlich der Publishable Key eingetragen ist.
- `doku-sync.mjs`, `export-wiki.mjs` nutzen `env.mjs`.

## WICH-1 Dokumentationsplattform

### WICH-1.2 Dokumentationsseiten
- **Update 4.1** (18.11.2026): Doku-Updates ohne SQL Editor: `npm run doku:sync` spielt `doku-updates/*.json` ein und zeigt pro Seite aktualisiert / unverändert / ⚠ KONFLIKT. Datenbank-Änderungen künftig per Supabase CLI (`npx supabase db push`). `0008_doku_…sql` entfällt.
- **Update 4** (18.11.2026): Seitenbaum auf- und zuklappbar. Jede Seite zeigt „Erstellt von“ und „Zuletzt geändert von“. Versionen mit Autor:in, freigebendem Admin und Notiz; Vergleich rot/grün; Admins können jede Änderung rückgängig machen. Neues **Änderungsprotokoll** für das ganze Wiki. **Doku-Abgleich** `wiki_doc_sync()`: Doku-Updates überschreiben nie Änderungen aus dem Wiki, sondern landen als ⚠ Konflikt in den Freigaben. **Wiki-Export nach Git** (`npm run wiki:export`, ohne vertrauliche Bereiche). Datenbank: `0007_wiki_verlauf.sql`, Doku-Update `0008_doku_2026-11-18.sql`.
- **Update 3** (18.11.2026): Wiki-Struktur nach Organigramm: Allgemein, Geschäftsführung, Business Development (Entwicklung, IT & Infrastruktur), Marketing, Akquise, Verkauf, Finanzen, Personal, Organisation – mit Rollen-Seiten als Vorlagen. Technische Doku unter Business Development (Adressen unverändert). Neue Rollen je Bereich, Bereichs-Bearbeiter, Finanzen/Personal/Geschäftsführung vertraulich. Startseite = Firmen-Wiki. Handy-Darstellung (`viewport`). Datenbank: `0006_wiki_struktur.sql`.
- **Update 2** (18.11.2026): Bearbeiten im Browser mit Block-Editor (BlockNote, „/“-Menü, Mermaid-Diagramme), Reiter Markdown und Vorschau. Admins veröffentlichen direkt; alle anderen schlagen vor (neue Seiten unter jeder lesbaren Seite, Änderungen an eigenen Seiten bzw. Seiten ihres Bereichs) – Freigabe durch Admins unter „Freigaben“ (nur mit Authenticator-Code). „Meine Vorschläge“ mit Status und Kommentar, Versionen ansehen und (Admins) wiederherstellen. Datenbank: `0004_wiki_editing.sql`. Doku-Aktualisierung `0005_wiki_docs_update.sql` (überschreibt nur unbearbeitete Seiten), neue Seite „Wiki benutzen“.
- **Update 1** (17.11.2026): Wiki in der App unter `/wiki`: Seitenbaum, Brotkrumen, formatierte Seiten mit Tabellen und gezeichneten Mermaid-Diagrammen, „Sichtbar für“ je Seite. Datenbank: `pages`, `page_access`, `page_versions` mit Zugriffsregeln, Versionen und Volltextsuche (`0002_wiki.sql`). Die 15 Doku-Seiten aus `docs/` sind importiert (`0003_wiki_import_docs.sql`). Navigation „Dashboard / Wiki“ im Kopf, Wiki-Kachel im Dashboard.

### Dokumentation
- **17.11.2026:** Dokumentation als Seitenbaum unter `docs/` angelegt (Überblick, Architektur mit Diagrammen, Entwicklung, Betrieb, Admin, Entscheidungslog, offene Punkte, Seitenvorlage, Dokumentationsregeln). Alte Einzeldateien `docs/supabase-e-mail-vorlagen.md` und `docs/admin-authenticator-zuruecksetzen.md` sind in den Seitenbaum umgezogen.

### WICH-1.1 Login und Rollen
- **Update 3c** (17.11.2026): Button „E-Mail erneut senden“ (mit 60-Sekunden-Wartezeit) nach der Registrierung, nach „Passwort vergessen“ und bei der Anmeldung, wenn die E-Mail-Adresse noch nicht bestätigt ist. E-Mail-Versand läuft über Brevo (Domain wich-immobilien.de authentifiziert).
- **Update 3b** (17.11.2026): Authenticator-App (TOTP) ist Pflicht: Einrichtung mit QR-Code beim ersten Login, Code-Abfrage bei jeder Anmeldung. Türsteher leitet automatisch weiter. Dashboard zeigt Name und Rollen. Anleitung zum Zurücksetzen durch Admins in `docs/admin-authenticator-zuruecksetzen.md`.
- **Update 3a.1** (17.11.2026): E-Mail-Links öffnen jetzt eine Seite mit Bestätigen-Button, damit Sicherheitsfilter (Microsoft Defender) den Einmal-Link nicht vorab verbrauchen. Supabase-Standardlinks (`?code=`) werden ebenfalls akzeptiert.
- **Update 3a** (17.11.2026): Registrierung (nur Freigabeliste), E-Mail-Bestätigung, Anmeldung, Abmeldung, Passwort vergessen / neu setzen, Türsteher (`proxy.ts`) für alle Seiten, Dashboard. An- und Abmeldungen werden protokolliert. Alles auf Deutsch und Englisch.
- **Update 2.1** (17.11.2026): `next.config.ts` korrigiert – Tailwind-Anbindung (`@tailwindcss/turbopack`) wiederhergestellt, Vorab-Rendering abgeschaltet (`cacheComponents: false`), weil jede Seite vom angemeldeten Benutzer abhängt.
- **Update 2** (17.11.2026): App-Grundgerüst (Next.js) im Ordner `web/`, Sprachumschalter Deutsch/Englisch für die ganze App, Verbindung zu Supabase, Startseite mit Verbindungsprüfung.
- **Update 1** (17.11.2026): Repo-Grundstruktur und Datenbank-Grundlage – Freigabeliste, Rollen, Profile, Protokoll, Pflicht zum Authenticator-Code.
