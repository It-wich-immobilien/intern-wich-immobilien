---
titel: "Entscheidungslog"
pfad: "/wiki/entscheidungen/entscheidungslog"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 11
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Entscheidungslog
Jede wichtige Entscheidung in einer Zeile: **was**, **warum**, **wer**. Neueste oben.

| Datum | Entscheidung | Begründung | Entschieden von |
|---|---|---|---|
| 19.11.2026 | **Sprache im KI-Chat:** Diktieren (Strg + Leertaste halten / 🎤) **und** Gespräch mit vorgelesenen Antworten (🎙) | Schneller als Tippen; unterwegs freihändig | Caleb (Kosten → Niclas) |
| 19.11.2026 | Spracherkennung mit **Voxtral (Mistral) über OpenRouter EU**, nicht die Browser-Erkennung | Chrome schickt Audio an Google; Voxtral läuft in der EU über unser bestehendes Konto | Caleb |
| 19.11.2026 | Vorlesen mit **natürlicher Stimme (Voxtral TTS)**, Ersatz Gerätestimme | Angenehmer zuzuhören; ohne EU-Verfügbarkeit bleibt nichts außerhalb des Geräts | Caleb |
| 18.11.2026 | **Admin-Dashboard** für alle mit Rolle Admin: Personen, Zugriff, Aktivitäten mit Namen, KI-Kosten | Überblick und Nachvollziehbarkeit ohne SQL | Caleb |
| 18.11.2026 | **Zugriff vergeben nur Admins** (auch nicht Mitglieder von 🔒 Bereichen) | Sehen/Bearbeiten ≠ Rechte vergeben | Caleb |
| 18.11.2026 | Pro Person sichtbar: **letzte Anmeldung + Änderungen**; KI nur Summen, keine Chat-Inhalte, keine Lesezugriffe | Nachvollziehbarkeit ja, Leistungskontrolle nein (DSGVO, § 87 BetrVG) | Caleb |
| 18.11.2026 | KI-Chat als **Fenster**, das beim Navigieren offen bleibt (schwebend/verschiebbar, rechter Rand, Vollbild) | Doku lesen und gleichzeitig fragen | Caleb |
| 18.11.2026 | **Gespeicherte Chats** pro Person (mehrere, mit Gesprächsverlauf); nur für die Person selbst sichtbar; 6 Monate unbenutzt → automatisch gelöscht | Arbeiten an mehreren Themen; DSGVO: nicht länger als nötig | Caleb |
| 18.11.2026 | **Kein Fragen-Limit** pro Person (ersetzt 50/Tag) | Nicht ausbremsen; Kostenschutz über Monatslimit am OpenRouter-Schlüssel | Caleb (Kosten → Niclas) |
| 18.11.2026 | KI-Chat findet Seiten über **unsere Suche** (KI macht Suchbegriffe), keine Embeddings | Kein weiterer Dienst, Rechte der Person gelten automatisch; später ausbaubar | Caleb |
| 18.11.2026 | 🔒 vertrauliche Bereiche gehen **nie** an die KI – auch nicht für Mitglieder | Gehälter/Bewerbungen verlassen nie unsere Systeme (Vorgabe Niclas) | Caleb |
| 18.11.2026 | ~~Chat-Gespräche werden nicht gespeichert~~ (ersetzt, s. oben); Admins sehen nur Summen der Nutzung | Datensparsamkeit; keine Leistungskontrolle Einzelner | Caleb |
| 18.11.2026 | Start-Modell **Claude Haiku 5.5** (EU-Route) | Schnell und günstig für Antworten aus vorgegebenen Seiten; jederzeit änderbar | Caleb (Kosten → Niclas) |
| 18.11.2026 | Benachrichtigungen in Wich Immobilien Intern (🔔) **und** per E-Mail | Admins sehen neue Vorschläge sofort; Verfasser:innen erfahren das Ergebnis | Caleb |
| 18.11.2026 | E-Mails von Wich Immobilien Intern über die **Brevo-API** (nicht SMTP) | Läuft bei jedem Hosting (auch Cloudflare); kein Zusatzpaket | Caleb |
| 18.11.2026 | Verschobene Seiten: alte Adressen leiten weiter | Links in anderen Seiten und Lesezeichen bleiben gültig | Caleb |
| 18.11.2026 | `npm audit`: 17 Warnungen aus Excalidraw akzeptiert, **kein** `audit fix --force` | Geprüft: keine im Browser ausnutzbar (Mermaid-Funktion in Excalidraw, Build-Werkzeuge, interne IDs). `--force` würde auf Excalidraw 0.17 zurückstufen und die Zeichenfläche brechen. Vor Livegang neu prüfen | Caleb |
| 18.11.2026 | Uploads: Bilder (PNG, JPG, WebP, GIF) + PDFs, max. **10 MB** | Screenshots, Fotos, Formulare; das Wiki wird kein zweites Laufwerk | Caleb |
| 18.11.2026 | Dateien werden nie gelöscht/überschrieben | Ältere Seitenversionen zeigen weiter ihre Bilder; Aufräumen später, falls Speicher knapp | Caleb |
| 18.11.2026 | Excalidraw-Schriften vom eigenen Server statt CDN | Keine Besucherdaten an Dritte (DSGVO, vgl. Google-Fonts-Urteil) | Caleb |
| 18.11.2026 | Reihenfolge Rest WICH-1.2: Zugriff + Vertraulich → Bilder + Excalidraw → Suche | Sicherheit vor Inhalten: Personal/Finanzen erst füllen, wenn „vertraulich“ existiert | Caleb |
| 18.11.2026 | Vertraulich = nur namentlich eingetragene Personen, auch keine Admins; aufheben nur durch Mitglieder | Vorgabe Niclas: Gehälter und Bewerbungen nicht für IT/Admin sichtbar | Caleb (Info an Niclas) |
| 18.11.2026 | Zeichnungen mit **Excalidraw** (bestätigt) | Freies Zeichnen im Wiki, Open Source, kein externer Dienst | Caleb |
| 18.11.2026 | Datenbank-Änderungen über Supabase CLI (`db push --remote`), Doku über `npm run doku:sync` | Kein SQL mehr von Hand kopieren; Reihenfolge und Stand nachvollziehbar | Caleb |
| 18.11.2026 | Updates automatisch: Doku per `npm run doku:sync` (Secret Key), Datenbank-Änderungen per Supabase CLI `db push` (Datenbank-Passwort) statt SQL Editor | Weniger Handarbeit, weniger Fehler; API-Schlüssel dürfen keine Tabellen anlegen | Caleb |
| 18.11.2026 | **Quelle der Doku = Wiki (Supabase)**; Git bekommt einen automatischen Export (`npm run wiki:export`) als Sicherung | Kolleg:innen bearbeiten im Browser; Supabase Free hat keine Backups; GitHub zeigt Verlauf | Caleb |
| 18.11.2026 | Doku-Updates aus der Entwicklung über `wiki_doc_sync()`: geänderte Seiten werden nie überschrieben, sondern als markierter Vorschlag („Konflikt“) in die Freigaben gelegt | Änderungen im Wiki gehen nie verloren; Unterschiede werden sichtbar | Caleb |
| 18.11.2026 | Versionen speichern Autor:in, freigebende:n Admin und Notiz; Admins können jede Änderung rückgängig machen (neue Version, nichts geht verloren) | Nachvollziehbarkeit; Fehler schnell korrigierbar | Caleb |
| 18.11.2026 | Vertrauliche Bereiche (Geschäftsführung, Finanzen, Personal) werden nicht nach Git exportiert | Vertrauliches gehört nicht ins Repository | Caleb |
| 18.11.2026 | Wiki-Struktur nach Organigramm: Bereiche als oberste Ebene, Rollen-Seiten als Vorlagen | Jeder findet sein Wissen dort, wo er im Unternehmen arbeitet | Caleb |
| 18.11.2026 | Neue Rollen je Bereich: `marketing`, `akquise`, `finance`, `hr`, `bizdev`; `sales` = Verkauf, `office` = Organisation | Bearbeitungsrechte je Bereich (Bereichs-Bearbeiter) | Caleb |
| 18.11.2026 | Finanzen und Personal nur für Geschäftsführung + eigenen Bereich sichtbar; Geschäftsführung nur für Geschäftsführung | Vertrauliche Inhalte | Caleb |
| 18.11.2026 | Technische Doku unter Business Development → Entwicklung / IT & Infrastruktur; Adressen bleiben gleich | Keine kaputten Links | Caleb |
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
| 17.11.2026 | Next.js: `cacheComponents: false` | Interne Plattform, jede Seite hängt vom Nutzer ab; einfacherer Code | Caleb |
| 17.11.2026 | Node.js **26 LTS** | Aktuelle LTS (Support bis 04/2029); Node 22 endet 04/2027 | Caleb |
| 17.11.2026 | Wich Immobilien Intern im Ordner `web/`, Datenbank in `supabase/` | Saubere Trennung; Setup-Tool braucht leeren Ordner | Caleb |
| 17.11.2026 | Schlüssel-Datei heißt `web/.env` | Teamkonvention | Caleb |
| 17.11.2026 | Code und Dateinamen Englisch, Oberfläche und Doku Deutsch (+ Englisch-Umschalter für ganz Wich Immobilien Intern) | Entwickler-Standard + Arbeitssprache | Caleb |
| 17.11.2026 | Login: E-Mail-Freigabeliste + Passwort + Authenticator statt Microsoft-Login | Volle Kontrolle, keine Microsoft-App-Registrierung nötig | Caleb |
| 17.11.2026 | Zwei Supabase-Projekte: `wich-dev` und (später) `wich-prod` | Tests verändern nie echte Daten | Caleb |
| 17.11.2026 | Ein Branch pro großem Ticket; Merge in `main` nach Abnahme | `main` bleibt immer lauffähig | Caleb |
| 17.11.2026 | Tickets als nummerierte Aufgaben in onOffice | Team arbeitet bereits in onOffice; Projekte-Modul nicht freigeschaltet | Caleb |
| 17.11.2026 | Updates als ZIP, Dateinamen bleiben gleich | Git verwaltet Versionen | Caleb |
| 16.11.2026 | Plattform selbst bauen statt Langdock | Volle Kontrolle, keine Kosten pro Nutzer, Anbindung an eigene Daten | Caleb |
| 16.11.2026 | KI über OpenRouter (Business, ZDR, nur EU) | Ein Schlüssel für mehrere Modelle; Datenschutz durch EU-Routing und keine Speicherung | Caleb / Niclas |

