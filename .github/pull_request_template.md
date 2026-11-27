<!-- Vorlage für jeden Pull Request dev → main. Häkchen setzen, bevor du auf „Merge“ klickst. -->

## Was geht live?
Tickets (erste Zeile der Commits): 

## Vor dem Merge
- [ ] Alles auf `dev` getestet (`npm run dev`, wich-dev)
- [ ] Jede Änderung hat ihren CHANGELOG-Eintrag
- [ ] Neue/geänderte Funktionen stehen in `doku-updates/…json` (Wiki) – bei Betriebsthemen auch in `SERVER-SETUP.md`, bei Code-Aufbau in `README.md`
- [ ] Neue Doku-Dateien seit dem letzten Livegang notiert:
      `git fetch origin` → `git diff --name-only origin/main origin/dev -- doku-updates/`
- [ ] Neue Migrationen seit dem letzten Livegang notiert:
      `git diff --name-only origin/main origin/dev -- supabase/migrations/`
- [ ] Diese Migrationen sind in **wich-prod** (`npx supabase migration list --remote`, Projekt geprüft) – **erst Datenbank, dann Code**

## Nach dem Merge (Server, `wich@srv2189737`)
- [ ] `bash /opt/wich-intern/repo/deploy/update.sh` → „== Läuft: …“
- [ ] Für jede neue Doku-Datei (älteste zuerst): `cd /opt/wich-intern/current/web && npm run doku:sync -- <datum>`
- [ ] Falls `deploy/dev-auffrischen.mjs` geändert: `cp /opt/wich-intern/current/deploy/dev-auffrischen.mjs ~/umzug/`
- [ ] Live-Seite kurz prüfen (Anmelden, betroffene Seiten)
- [ ] Laptop: `cd web` → `npm run wiki:export` → Commit „Wiki-Export“ auf `dev`
