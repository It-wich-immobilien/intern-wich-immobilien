# Changelog

## WICH-1 Dokumentationsplattform

### WICH-1.2 Dokumentationsseiten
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
