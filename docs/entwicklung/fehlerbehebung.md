---
titel: "Fehlerbehebung – bekannte Probleme"
pfad: "/wiki/entwicklung/fehlerbehebung"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 2
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Fehlerbehebung – bekannte Probleme
Probleme, die beim Aufbau aufgetreten sind – mit Ursache und Lösung.

| Meldung / Symptom | Ursache | Lösung |
|---|---|---|
| `node : The term 'node' is not recognized` | Node nicht installiert oder VS Code nicht neu gestartet | Node installieren, VS Code komplett schließen und öffnen, notfalls PC neu starten |
| `git: 'HEAD' is not a commit and a branch … cannot be created` | Neues Repo ohne ersten Commit | Erst auf `main` einen Commit (README + .gitignore) machen und pushen, dann Branch anlegen |
| `Make sure you configure your "user.name" and "user.email"` | Git-Identität fehlt | `git config --global user.name/user.email` (siehe Einrichtung) |
| `npm error enoent Could not read package.json` | Terminal steht im falschen Ordner | `cd web` |
| `npm error Missing script: "dev"` | `create-next-app` lief nicht durch, `package.json` ist fast leer | `web` umbenennen, `create-next-app` neu ausführen, eigene Dateien zurückkopieren |
| `create-next-app` verweigert den Ordner | Ordner ist nicht leer | Wich Immobilien Intern im eigenen Unterordner `web/` anlegen |
| Wich Immobilien Intern ohne Design (nur schwarze Schrift) | Tailwind-Anbindung in `next.config.ts` fehlt | `turbopack.rules["*.css"]` mit `@tailwindcss/turbopack` muss in `next.config.ts` stehen. **Generierte Konfigurationsdateien nie komplett ersetzen, nur ergänzen** |
| `Route "/": Next.js encountered runtime data during prerendering` | Next.js 16 will Seiten vorab bauen, unsere hängen aber vom Nutzer ab | `cacheComponents: false` in `next.config.ts` |
| Roter Punkt „Keine Verbindung zur Datenbank“, im Terminal fehlt `- Environments: .env` | `.env` liegt nicht in `web/` oder heißt falsch | Datei muss genau `web/.env` heißen; nach Änderung Wich Immobilien Intern neu starten |
| Browser: `DNS_PROBE_FINISHED_NXDOMAIN` für `xxxx.supabase.co` | Platzhalter statt echter Projekt-URL | Echte URL: Supabase → Project Settings → Data API |
| `Cannot read properties of undefined (reading 'setup')` | `de.json`/`en.json` beim Kopieren nicht ersetzt | Texte-Dateien aus dem Update erneut kopieren, „Ersetzen“ wählen |
| „Der Link ist ungültig oder abgelaufen“ | Alte E-Mail-Vorlage / Link schon benutzt / Scanner | Vorlagen mit `/auth/bestaetigen` speichern; neue E-Mail anfordern |
| Registrierung: „Etwas ist schiefgelaufen“ | E-Mail-Versand fehlgeschlagen (Status 500) | Supabase → Logs → Auth → Eintrag → Raw → `error` lesen |
| Supabase-Log: `525 "5.7.1 Unauthorized IP address"` | Brevo blockiert unbekannte IP-Adressen für SMTP | Brevo → Security → Authorized IPs → **SMTP keys** deaktivieren |
| Brevo-Log: „Sent“, dann „Error“ | Domain nicht bei Brevo authentifiziert | DKIM-Einträge bei ALL-INKL, Domain in Brevo authentifizieren |
| Keine E-Mail bei erneuter Registrierung | Konto existiert schon → Supabase schickt bewusst nichts | Anmelden oder Nutzer in Supabase löschen und neu registrieren |
| Gelber Hinweis `Using the user object as returned from supabase.auth.getSession()…` | Supabase-Hinweis beim Lesen des Authenticator-Status | Harmlos – der Türsteher prüft vorher mit `getClaims()` |

