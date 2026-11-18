---
titel: Entwicklungsumgebung einrichten
bereich: 3 Entwicklung
zugriff: alle
stand: 17.11.2026
autor: Caleb James
---

# Entwicklungsumgebung einrichten

Für neue Entwickler:innen – Schritt für Schritt auf einem Windows-Firmengerät.

## Voraussetzungen
| Programm | Wofür | Installation |
|---|---|---|
| **Node.js 26 (LTS)** | Führt die App aus; enthält `npm` (wie `pip`) und `npx` | `winget install OpenJS.NodeJS.LTS` oder nodejs.org |
| **Git** | Versionsverwaltung | git-scm.com |
| **VS Code** | Editor, Git-Bedienung | code.visualstudio.com |
| **Authenticator-App** | Login in die App | Microsoft / Google Authenticator auf dem Handy |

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
6. **Freischalten lassen:** Ein Admin trägt deine E-Mail in die Freigabeliste ein
   (siehe [Benutzer verwalten](../05-admin/benutzer-verwalten.md)).

## Jeden Tag
```bash
cd web
npm run dev
```
→ http://localhost:3000 · Beenden: `Ctrl+C` im Terminal.

Das Terminal muss in `…\web>` stehen. Steht es woanders: `cd web`.

## Neues Paket hinzufügen
```bash
npm install paketname
```
Trägt es automatisch in `package.json` und `package-lock.json` ein – beide Dateien committen.
