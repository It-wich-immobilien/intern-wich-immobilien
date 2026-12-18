# intern-wich-immobilien

Interne Plattform der Wich Immobilien GmbH: Dokumentation (Wiki), Aufgaben und Tickets, onOffice-Daten, KI-Chat mit den KI-Agenten Felix (IT-Hilfe) und Lena (Aufgaben & Tickets).

## Regeln
- Nur Firmenkonten, Firmengeräte, Firmenzahlung.
- Keine Schlüssel oder Passwörter im Code – nur in `web/.env` und im Passwort-Manager.
- Entwicklung nur auf **wich-dev** (Testkonten + jede Nacht eine anonymisierte Kopie von wich-prod). Echte Daten nur in **wich-prod**.

## Arbeitsweise
- Gearbeitet wird im Branch **`dev`** (seit 27.11.2026), `main` ist das, was live läuft
- Commit-Nachricht mit Ticketnummer am Anfang: `WICH-6.4: Ursache und Lösung beim Erledigen`
- Live: Pull Request `dev` → `main` („Create a merge commit“, kein Squash); nichts direkt auf `main` pushen
- **Dringend (Hotfix):** eigener Branch `hotfix/<ticket>` (z. B. `hotfix/wich-13`) – von `main`, wenn die Änderung unabhängig ist, sonst von `dev`. Testen (`npm run build`), Migration zuerst nach wich-prod, Pull Request `hotfix/…` → `main` (Merge-Commit), `update.sh`. **Danach sofort** `git checkout dev`, `git merge origin/main`, `git push` – sonst laufen `dev` und `main` auseinander. Hotfix-Branch danach löschen.
- Doku: kommt mit dem Code – jede Änderung bringt ihre `doku-updates/…json` mit, `update.sh` übernimmt neue Doku-Dateien beim Livegang automatisch ins Wiki
- Live stellen: **erst Datenbank, dann Code** – neue Migrationen nach wich-prod pushen, dann PR mergen, dann auf dem Server `bash /opt/wich-intern/repo/deploy/update.sh` (siehe `SERVER-SETUP.md`). Umgekehrt zeigt die App „column … does not exist“.
- ZIP/Änderung mit neuer Datei in `supabase/migrations/`: direkt danach `npx supabase db push --remote` (wich-dev), dann erst die App testen
- Pull Request: die Checkliste aus `.github/pull_request_template.md` erscheint automatisch – erst abhaken, dann mergen (Doku, Migrationen, Reihenfolge)
- Commits erscheinen Sekunden nach `git push` an den Tickets (GitHub-Webhook, alle Ticketnummern der **ersten Zeile**)

## Ordner
| Ordner | Inhalt |
|---|---|
| `supabase/migrations/` | Datenbank-Änderungen, nummeriert (`0001_…`, `0002_…`) – erst wich-dev, dann wich-prod |
| `deploy/` | Server: Einrichtung, Dienst, Update-Skript, nächtliche Kopie nach wich-dev |
| `doku-updates/` | Doku-Updates fürs Wiki (`npm run doku:sync`) |
| `web/` | Die App (Next.js) |
| `web/src/i18n/messages/` | Alle Texte der App: `de.json` (Deutsch), `en.json` (Englisch) |

## Umgebung (wie venv + requirements.txt in Python)
| Datei / Ordner | Zweck |
|---|---|
| `.nvmrc` | Node-Version (26) |
| `web/package.json` | Liste der Pakete |
| `web/package-lock.json` | Exakte Version jedes Pakets – wird mit hochgeladen |
| `web/node_modules/` | Installierte Pakete, nur lokal – wird nie hochgeladen |
| `web/.env` | Schlüssel und `SITE_URL` – nur lokal, nie hochladen |

## App lokal starten
Voraussetzung: Node.js 26 (LTS) (siehe `.nvmrc`).

```bash
cd web
npm ci                 # installiert exakt die Versionen aus package-lock.json
cp .env.example .env   # einmalig, dann Werte aus dem Passwort-Manager eintragen
npm run dev            # App läuft auf http://localhost:3000
```

Neues Paket hinzufügen: `npm install paketname` – trägt es automatisch in
`package.json` und `package-lock.json` ein. Beide Dateien committen.

## Texte ändern oder neue Texte hinzufügen
Jeder Text steht in **beiden** Dateien `de.json` und `en.json` unter demselben Schlüssel.
Fehlt ein Text auf Englisch, meldet die App beim Bauen einen Fehler.

## Seiten
| Adresse | Inhalt | Ohne Anmeldung erreichbar |
|---|---|---|
| `/` | Dashboard | nein |
| `/anmelden` | Anmeldung | ja |
| `/registrieren` | Registrierung (nur Freigabeliste) | ja |
| `/passwort-vergessen` | Link zum Zurücksetzen anfordern | ja |
| `/passwort-neu` | Neues Passwort festlegen (über E-Mail-Link) | nein |
| `/auth/confirm` | Nimmt Links aus E-Mails entgegen und leitet weiter | ja |
| `/auth/bestaetigen` | Bestätigen-Button für Links aus E-Mails | ja |
| `/mfa/einrichten` | Authenticator-App einrichten (erste Anmeldung) | nein |
| `/mfa/pruefen` | Code aus der Authenticator-App eingeben | nein |
| `/wiki` | Dokumentation (Wiki) mit Seitenbaum | nein |
| `/wiki/bearbeiten/<id>`, `/wiki/neu`, `/wiki/versionen/<id>` | Bearbeiten, neue Seite, Versionen | nein |
| `/wiki/vorschlaege`, `/wiki/freigaben` | Meine Vorschläge, Freigaben (Admins) | nein |
| `/wiki/protokoll` | Änderungsprotokoll | nein |
| `/wiki/zugriff/<id>` | Zugriff einer Seite, vertraulich stellen (Admins; in vertraulichen Bereichen die Mitglieder) | nein |
| `/wiki/datei/<seite>/<datei>` | Hochgeladene Bilder, PDFs, Zeichnungen (Zugriff wie die Seite) | nein |
| `/wiki/suche?q=…` | Suche | nein |
| `/wiki/verschieben/<id>` | Seite verschieben | nein |
| `/benachrichtigungen` | Benachrichtigungen (Glocke) | nein |
| `/chat` | Öffnet das KI-Chat-Fenster (WICH-1.3; der Chat ist auf jeder Seite unten rechts) | nein |
| `/aufgaben`, `/aufgaben/neu` | Meine Aufgaben, neue Aufgabe (AUF) | nein |
| `/board`, `/board/neu` | IT-Board (Admins), neues WICH-Ticket | nein |
| `/tickets/<nummer>` | Ein Ticket (IT, AUF, WICH, IDEE) mit Verlauf, Kommentaren, Lösung (IT) | nein |
| `/ki-team` | KI-Team (Felix, Lena, KI-Team Marketing) – für Admins oben das Daily Stand-up; `/ki-agenten` leitet weiter | nein |
| `/ki-team/<agent>` | Profil, Zahlen; für Admins Gespräch mit dem Agenten und Protokoll | nein |
| `/ki-team/marketing/<id>`, `/ki-team/marketing/aufgaben` | Karten der KI-Assistenten im Marketing, Aufgaben im Marketing | nein |
| `/admin` | Admin-Dashboard: Übersicht, Personen, Wer sieht was, Aktivitäten (nur Admins) | nein |

Der Türsteher steht in `web/src/proxy.ts` → `web/src/lib/supabase/proxy.ts`.

## KI-Chat und KI-Agenten
- Chat-Anfragen: `web/src/app/api/chat/route.ts` (Wiki-Suche, gelöste IT-Tickets, offene Tickets, Systemprompt). KI über OpenRouter (EU, ohne Speicherung).
- Agenten: `web/src/lib/ai/agents.ts` (Name, Bild in `web/public/agenten/`), Texte unter `agents.<id>` in `de.json`/`en.json`, Regeln in `lib/ai/agentProfile.ts`. Antworten als Agent beginnen mit `[[felix]]` / `[[lena]]`.
- Vorschläge (Karten im Chat): `lib/ai/ticketDraft.ts`; Anlegen/Ändern nur per Klick über `lib/ai/chatTicket.ts` (Felix) und `lib/ai/lenaActions.ts` (Lena) – mit denselben Rechten wie die Formulare.
- Daily Stand-up (9:00, über `/api/cron`) und Gespräch mit dem Agenten brauchen `SUPABASE_SECRET_KEY` – auf dem Laptop in `web/.env.local` (wich-dev-Key), auf dem Server in `/opt/wich-intern/shared/`.
- Neuer Agent: Eintrag in `AGENT_IDS`/`AGENTS`, Texte de/en, Regeln, Abschnitt mit eigener Markierung im Systemprompt.
- Ausführlich: Wiki → Architektur → KI-Chat.

## Anmeldung in drei Stufen
1. E-Mail + Passwort
2. Code aus der Authenticator-App (Pflicht für alle)
3. Erst dann gibt die Datenbank Daten frei (Regel `aal2` in `0001_foundation.sql`)

Authenticator verloren → `docs/05-admin/authenticator-zuruecksetzen.md`

## Live-Betrieb
https://intern.wich-immobilien.de – Hostinger-Server mit Supabase **wich-prod**. Alles dazu: `SERVER-SETUP.md` und Wiki → Server und Domain.

**Test-Version:** https://intern-dev.wich-immobilien.de – Branch `dev` mit Supabase **wich-dev** (anonymisierte Daten, jede Nacht neu), zum Ausprobieren vor dem Livegang. Erkennbar an der **gelben Leiste „Testversion“** oben und „TEST ·“ im Browser-Tab (auch auf dem Laptop) – `web/src/lib/stage.ts` erkennt das an der verbundenen Datenbank. Aktualisieren: auf dem Server `bash /opt/wich-intern-dev/repo/deploy/update.sh --dev` (SERVER-SETUP 10).

## Dokumentation
**Quelle ist das Wiki in der App** (`/wiki`). Der Ordner `docs/` ist ein automatischer Export als Sicherung:
```bash
cd web
npm run wiki:export   # vor jedem Push (liest wich-dev = nächtliche Kopie von wich-prod)
```
Nicht von Hand in `docs/` arbeiten – Änderungen im Wiki machen.

## Änderungen
Siehe `CHANGELOG.md`.
