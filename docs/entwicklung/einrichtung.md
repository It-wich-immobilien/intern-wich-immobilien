---
titel: "Entwicklungsumgebung einrichten"
pfad: "/wiki/entwicklung/einrichtung"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 6
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Entwicklungsumgebung einrichten
Für neue Entwickler:innen – Schritt für Schritt auf einem Windows-Firmengerät.

## Voraussetzungen
| Programm | Wofür | Installation |
|---|---|---|
| **Node.js 26 (LTS)** | Führt Wich Immobilien Intern aus; enthält `npm` (wie `pip`) und `npx` | `winget install OpenJS.NodeJS.LTS` oder nodejs.org |
| **Git** | Versionsverwaltung | git-scm.com |
| **VS Code** | Editor, Git-Bedienung | code.visualstudio.com |
| **Authenticator-App** | Login in Wich Immobilien Intern | Microsoft / Google Authenticator auf dem Handy |

Danach VS Code **komplett schließen und neu öffnen**, sonst findet das Terminal `node` nicht.

### Python-Vergleich
| Python | Node (dieses Projekt) |
|---|---|
| `venv/` | `web/node_modules/` (automatisch, nie hochladen) |
| `requirements.txt` | `web/package.json` |
| `pip freeze` | `web/package-lock.json` (exakte Versionen, wird hochgeladen) |
| `pip install -r …` | `npm ci` |

## Einmalig einrichten
1. **Git-Identität** (Terminal):
   ```bash
   git config --global user.name "Vorname Nachname"
   git config --global user.email "name@wich-immobilien.de"
   ```
2. **Repo klonen:** VS Code → `Ctrl+Shift+P` → *Git: Clone* → Repo `intern-wich-immobilien`
3. **Branch wählen:** unten links → `wich-1-dokumentation` (oder der aktuelle Ticket-Branch)
4. **Pakete installieren:**
   ```bash
   cd web
   npm ci
   ```
5. **Schlüssel eintragen:** `web/.env.example` kopieren → als `web/.env` speichern → Werte aus dem Passwort-Manager:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<projekt-id>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
   SITE_URL=http://localhost:3000
   ```
   - Ohne `/` am Ende, ohne Anführungszeichen, ohne Leerzeichen.
   - **Nie** den Secret Key (`sb_secret_…`) eintragen.
   - Optional für E-Mail-Benachrichtigungen (nur wer sie testen muss): `BREVO_API_KEY=xkeysib-…`
     (eigener Brevo-API-Schlüssel, nur im Passwort-Manager, **nie** mit `NEXT_PUBLIC_`). Ohne ihn gibt es nur 🔔 in Wich Immobilien Intern.
   - Für den KI-Chat: `OPENROUTER_API_KEY=sk-or-…` (siehe [KI-Chat](../architektur/ki-chat.md)). Ohne ihn zeigt der Chat „noch nicht eingerichtet“.
6. **Freischalten lassen:** Ein Admin trägt deine E-Mail in die Freigabeliste ein
   (siehe [Benutzer verwalten](../admin/benutzer-verwalten.md)).

### Nur für Admins: Updates einspielen
| Was | Befehl (im Ordner `web`) | Braucht |
|---|---|---|
| Doku-Update ins Wiki | `npm run doku:sync` | `SUPABASE_SECRET_KEY` |
| Wiki-Sicherung nach Git | `npm run wiki:export` | `SUPABASE_SECRET_KEY` |
| Datenbank-Änderungen (`supabase/migrations/`) | `npx supabase db push --remote` (im Hauptordner) | Supabase-Login + Datenbank-Passwort |

**Warum zwei Schlüssel?** Der Secret Key darf Daten lesen/schreiben und Funktionen aufrufen,
aber **keine Tabellen oder Funktionen anlegen**. Dafür braucht es das **Datenbank-Passwort** (Supabase CLI).

**Supabase CLI einmalig einrichten** (im Hauptordner `intern-wich-immobilien`):
```bash
npx supabase login
npx supabase init
npx supabase link --project-ref <projekt-id>
```
Bereits von Hand ausgeführte Dateien als erledigt markieren (Nummern anpassen).
Mit `--remote` (die CLI ab Version 3 zielt sonst auf eine lokale Test-Datenbank mit Docker):
```bash
npx supabase migration repair --status applied 0001 0002 0003 0004 0005 0006 0007 --remote
```
Danach bei jedem Update nur noch: `npx supabase db push --remote`.

### Nur für Admins: Wiki-Export nach Git
Für `npm run wiki:export` zusätzlich in `web/.env`:
```
SUPABASE_SECRET_KEY=sb_secret_…
```
Wert: Supabase → Project Settings → **API Keys** → **Secret key**. Dieser Schlüssel umgeht alle Zugriffsregeln:
**nur auf dem Admin-Laptop, nur im Passwort-Manager, niemals mit `NEXT_PUBLIC_` und niemals im Code.**

Und einmalig in `web/package.json` unter `"scripts"` ergänzen:
```json
"wiki:export": "node --env-file=.env scripts/export-wiki.mjs",
"doku:sync": "node --env-file=.env scripts/doku-sync.mjs"
```

## Jeden Tag
```bash
cd web
npm run dev
```
→ http://localhost:3000 · Beenden: `Ctrl+C` im Terminal.

Das Terminal muss in `…\web>` stehen. Steht es woanders: `cd web`.

## Zeichen-Schriften (Excalidraw)
`npm install` kopiert die Schriften der Zeichenfläche automatisch nach `web/public/excalidraw/fonts`
(Skript `scripts/copy-excalidraw-fonts.mjs`, in `package.json` als `"postinstall"`).
Der Ordner wird erzeugt und steht in `.gitignore`. Fehlen Schriften in Zeichnungen: `npm install` erneut ausführen.

## Neues Paket hinzufügen
```bash
npm install paketname
```
Trägt es automatisch in `package.json` und `package-lock.json` ein – beide Dateien committen.

