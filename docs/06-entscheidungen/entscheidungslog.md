---
titel: Entscheidungslog
bereich: 6 Entscheidungen
zugriff: alle
stand: 17.11.2026
autor: Caleb James
---

# Entscheidungslog

Jede wichtige Entscheidung in einer Zeile: **was**, **warum**, **wer**. Neueste oben.

| Datum | Entscheidung | Begründung | Entschieden von |
|---|---|---|---|
| 18.11.2026 | Wiki ist ab jetzt die Quelle der Doku; Doku-Updates überschreiben nur unbearbeitete Seiten | Änderungen im Wiki dürfen nie durch Entwickler-Updates verloren gehen | Caleb |
| 18.11.2026 | Vorschläge für neue Seiten unter jeder lesbaren Seite | Jeder kann Wissen beitragen; Admin entscheidet bei der Freigabe | Caleb |
| 18.11.2026 | Auch Änderungen an bestehenden Seiten brauchen Freigabe; alte Version bleibt bis dahin online | Qualität und Kontrolle; Fehler gehen nicht sofort live | Caleb |
| 18.11.2026 | Bearbeiten nur im eigenen Bereich (Rolle als Bereichs-Bearbeiter) oder eigene Seiten | Vertrieb ändert keine Technik-Seiten und umgekehrt | Caleb |
| 18.11.2026 | Vorerst keine Team-Bereiche (Vertrieb, Office …); Admins legen sie bei Bedarf an | Erst Inhalte, dann Struktur | Caleb |
| 18.11.2026 | Code-Sprachen im Editor fest definiert inkl. Mermaid; Code-Blöcke ohne Sprache werden zu „text“ | BlockNote lehnt unbekannte Sprachen ab – Diagramme sollen beim Bearbeiten erhalten bleiben | Caleb |
| 17.11.2026 | Wiki-Adressen über `path` (z. B. `/wiki/admin/benutzer-verwalten`) | Lesbare, teilbare Links; passt zum Seitenbaum | Caleb |
| 17.11.2026 | Seiteninhalt als Markdown (+ Editor-Format ab Update 2) | Markdown ist lesbar, durchsuchbar und ideal für den KI-Chat | Caleb |
| 17.11.2026 | Doku aus `docs/` als erster Wiki-Inhalt importiert | Wiki ist ab Tag 1 gefüllt | Caleb |
| 17.11.2026 | Bilder in Supabase Storage (privat, gleiche Rechte wie die Seite) | Keine Zusatzkosten, Zugriffsschutz wie bei Seiten | Caleb |
| 17.11.2026 | Zeichnungen: Mermaid (technisch) + Excalidraw (freies Zeichnen) | Entwickler schreiben Diagramme als Text, alle anderen zeichnen frei | Caleb |
| 17.11.2026 | Editor: Block-Editor wie Confluence/Notion (BlockNote) | Ohne Vorkenntnisse bedienbar, kostenlos, Open Source | Caleb |
| 17.11.2026 | Dokumentation laufend mit jedem Update; Update erst fertig mit Doku | Niemand muss nachfragen; Vorgabe aus Niclas’ Arbeitsweise | Caleb |
| 17.11.2026 | `_dmarc` um `rua=mailto:rua@dmarc.brevo.com` ergänzt | Von Brevo für die Authentifizierung verlangt; `p=none` bleibt, Zustellung unverändert, rückgängig machbar | Caleb (Info an Niclas) |
| 17.11.2026 | Domain `wich-immobilien.de` bei Brevo authentifiziert (DKIM) | Sonst lehnen Empfänger-Server E-Mails im Namen der Domain ab | Caleb (Info an Niclas) |
| 17.11.2026 | E-Mail-Versand über **Brevo** statt ALL-INKL-SMTP | ALL-INKL-SMTP ließ sich nicht verbinden; Brevo ist für System-E-Mails gebaut, EU, kostenloser Plan | Caleb |
| 17.11.2026 | Brevo: IP-Sperre nur für SMTP-Schlüssel aus | Supabase sendet von wechselnden IPs; API-Schlüssel bleiben geschützt | Caleb |
| 17.11.2026 | Absender `it@wich-immobilien.de` statt `noreply@` | Bestehendes IT-Postfach, nur interne Empfänger | Caleb |
| 17.11.2026 | Button „E-Mail erneut senden“ mit 60 s Wartezeit | Supabase erlaubt 1 E-Mail pro Minute und Person | Caleb |
| 17.11.2026 | E-Mail-Links öffnen eine Seite mit Bestätigen-Button | Sicherheitsfilter (Microsoft Defender) verbrauchen sonst den Einmal-Link | Caleb |
| 17.11.2026 | Authenticator-Pflicht für alle; Verlust → Admin setzt zurück | Schutz gegen gestohlene Passwörter; Backup-Codes gehen ebenso verloren | Caleb |
| 17.11.2026 | Passwort mindestens 12 Zeichen | Aktuelle Empfehlung | Caleb |
| 17.11.2026 | Seitenadressen auf Deutsch (`/anmelden` …) | Deutsch ist Arbeitssprache | Caleb |
| 17.11.2026 | Next.js: `cacheComponents: false` | Interne App, jede Seite hängt vom Nutzer ab; einfacherer Code | Caleb |
| 17.11.2026 | Node.js **26 LTS** | Aktuelle LTS (Support bis 04/2029); Node 22 endet 04/2027 | Caleb |
| 17.11.2026 | App im Ordner `web/`, Datenbank in `supabase/` | Saubere Trennung; Setup-Tool braucht leeren Ordner | Caleb |
| 17.11.2026 | Schlüssel-Datei heißt `web/.env` | Teamkonvention | Caleb |
| 17.11.2026 | Code und Dateinamen Englisch, App und Doku Deutsch (+ Englisch-Umschalter für die ganze App) | Entwickler-Standard + Arbeitssprache | Caleb |
| 17.11.2026 | Login: E-Mail-Freigabeliste + Passwort + Authenticator statt Microsoft-Login | Volle Kontrolle, keine Microsoft-App-Registrierung nötig | Caleb |
| 17.11.2026 | Zwei Supabase-Projekte: `wich-dev` und (später) `wich-prod` | Tests verändern nie echte Daten | Caleb |
| 17.11.2026 | Ein Branch pro großem Ticket; Merge in `main` nach Abnahme | `main` bleibt immer lauffähig | Caleb |
| 17.11.2026 | Tickets als nummerierte Aufgaben in onOffice | Team arbeitet bereits in onOffice; Projekte-Modul nicht freigeschaltet | Caleb |
| 17.11.2026 | Updates als ZIP, Dateinamen bleiben gleich | Git verwaltet Versionen | Caleb |
| 16.11.2026 | Plattform selbst bauen statt Langdock | Volle Kontrolle, keine Kosten pro Nutzer, Anbindung an eigene Daten | Caleb |
| 16.11.2026 | KI über OpenRouter (Business, ZDR, nur EU) | Ein Schlüssel für mehrere Modelle; Datenschutz durch EU-Routing und keine Speicherung | Caleb / Niclas |
