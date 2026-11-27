# intern-wich-immobilien

Interne Plattform der Wich Immobilien GmbH: Dokumentation, Onboarding, KI-Chat.

## Regeln
- Nur Firmenkonten, Firmengeräte, Firmenzahlung.
- Keine Schlüssel oder Passwörter im Code – nur in `web/.env` und im Passwort-Manager.
- Entwicklung nur auf **wich-dev** (Testkonten + jede Nacht eine anonymisierte Kopie von wich-prod). Echte Daten nur in **wich-prod**.

## Arbeitsweise
- Großes Ticket = ein Branch, z. B. `wich-1-dokumentation`
- Teilaufgaben (WICH-1.1, 1.2 …) = Commits auf diesem Branch
- Commit-Nachricht: `WICH-1.1 Update 2: App-Grundgerüst mit Sprachumschalter`
- Merge in `main` per Pull Request („Create a merge commit“) – `main` ist das, was live läuft
- Live stellen: auf dem Server `bash /opt/wich-intern/repo/deploy/update.sh` (siehe `SERVER-SETUP.md`)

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
| `/admin` | Admin-Dashboard: Übersicht, Personen, Wer sieht was, Aktivitäten (nur Admins) | nein |

Der Türsteher steht in `web/src/proxy.ts` → `web/src/lib/supabase/proxy.ts`.

## Anmeldung in drei Stufen
1. E-Mail + Passwort
2. Code aus der Authenticator-App (Pflicht für alle)
3. Erst dann gibt die Datenbank Daten frei (Regel `aal2` in `0001_foundation.sql`)

Authenticator verloren → `docs/05-admin/authenticator-zuruecksetzen.md`

## Live-Betrieb
https://intern.wich-immobilien.de – Hostinger-Server mit Supabase **wich-prod**. Alles dazu: `SERVER-SETUP.md` und Wiki → Server und Domain.

## Dokumentation
**Quelle ist das Wiki in der App** (`/wiki`). Der Ordner `docs/` ist ein automatischer Export als Sicherung:
```bash
cd web
npm run wiki:export   # vor jedem Push (liest wich-dev = nächtliche Kopie von wich-prod)
```
Nicht von Hand in `docs/` arbeiten – Änderungen im Wiki machen.

## Änderungen
Siehe `CHANGELOG.md`.
