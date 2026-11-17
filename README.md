# intern-wich-immobilien

Interne Plattform der Wich Immobilien GmbH: Dokumentation, Onboarding, KI-Chat.

## Regeln
- Nur Firmenkonten, Firmengeräte, Firmenzahlung.
- Keine Schlüssel oder Passwörter im Code – nur in `web/.env` und im Passwort-Manager.
- Entwicklung nur auf **wich-dev** mit Testdaten.

## Arbeitsweise
- Großes Ticket = ein Branch, z. B. `wich-1-dokumentation`
- Teilaufgaben (WICH-1.1, 1.2 …) = Commits auf diesem Branch
- Commit-Nachricht: `WICH-1.1 Update 2: App-Grundgerüst mit Sprachumschalter`
- Merge in `main` erst nach Abnahme durch Niclas

## Ordner
| Ordner | Inhalt |
|---|---|
| `supabase/migrations/` | Datenbank-Änderungen, nummeriert (`0001_…`, `0002_…`) |
| `web/` | Die App (Next.js) |
| `web/src/i18n/messages/` | Alle Texte der App: `de.json` (Deutsch), `en.json` (Englisch) |

## Umgebung (wie venv + requirements.txt in Python)
| Datei / Ordner | Zweck |
|---|---|
| `.nvmrc` | Node-Version (26) |
| `web/package.json` | Liste der Pakete |
| `web/package-lock.json` | Exakte Version jedes Pakets – wird mit hochgeladen |
| `web/node_modules/` | Installierte Pakete, nur lokal – wird nie hochgeladen |
| `web/.env` | Schlüssel – nur lokal, nie hochladen |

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

## Änderungen
Siehe `CHANGELOG.md`.
