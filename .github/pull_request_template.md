<!-- Vorlage für jeden Pull Request dev → main. Häkchen setzen, bevor du auf „Merge“ klickst. -->

## Was geht live?
Tickets (erste Zeile der Commits): 

## Vor dem Merge
- [ ] Alles auf `dev` getestet (`npm run dev`, wich-dev)
- [ ] Jede Änderung hat ihren CHANGELOG-Eintrag
- [ ] Neue/geänderte Funktionen stehen in `doku-updates/…json` (Wiki) – bei Betriebsthemen auch in `SERVER-SETUP.md`, bei Code-Aufbau in `README.md`
- [ ] Neue Doku-Dateien seit dem letzten Livegang (kommen beim Update automatisch ins Wiki):
      `git fetch origin` → `git diff --name-only origin/main origin/dev -- doku-updates/`
- [ ] Neue Migrationen seit dem letzten Livegang notiert:
      `git diff --name-only origin/main origin/dev -- supabase/migrations/`
- [ ] Diese Migrationen sind in **wich-prod** (`npx supabase migration list --remote`, Projekt geprüft) – **erst Datenbank, dann Code**

## Nach dem Merge (Server, `wich@srv2189737`)
- [ ] `bash /opt/wich-intern/repo/deploy/update.sh` → „== Läuft: …“
- [ ] Ausgabe prüfen: je neue Doku-Datei eine Zeile „== Doku: <datum>“ ohne „!!“ (Doku-Abgleich und dev-auffrischen.mjs laufen automatisch)
- [ ] Bei „KONFLIKT“: Wiki → Freigaben (Seite wurde im Wiki geändert, Update wartet dort)
- [ ] Live-Seite kurz prüfen (Anmelden, betroffene Seiten)
- [ ] Laptop: `cd web` → `npm run wiki:export` → Commit „Wiki-Export“ auf `dev`
