#!/usr/bin/env bash
# Neue Version von Wich Intern einspielen – als Benutzer "wich" auf dem Server:
#   bash /opt/wich-intern/repo/deploy/update.sh            (Branch aus BRANCH, Standard: main)
#   BRANCH=wich-3-ticketsystem bash /opt/wich-intern/repo/deploy/update.sh
# Ablauf: Code holen → in neuen Ordner kopieren → Pakete + Bauen → erst wenn alles klappt umschalten und neu
# starten. Schlägt das Bauen fehl, läuft die alte Version einfach weiter. Die letzten 3 Versionen bleiben liegen
# (zurück: bash update.sh --zurueck).
set -euo pipefail
BASE=/opt/wich-intern
BRANCH="${BRANCH:-main}"

if [[ "${1:-}" == "--zurueck" ]]; then
  prev=$(ls -1d $BASE/releases/*/ | sort | tail -n 2 | head -n 1)
  [[ -z "$prev" ]] && { echo "Keine ältere Version vorhanden."; exit 1; }
  ln -sfn "$prev" $BASE/current
  sudo /usr/bin/systemctl restart wich-intern
  echo "Zurück auf: $prev"; exit 0
fi

cd $BASE/repo
git fetch --quiet origin
git checkout --quiet "$BRANCH"
git reset --quiet --hard "origin/$BRANCH"
COMMIT=$(git rev-parse --short HEAD)
REL=$BASE/releases/$(date +%Y%m%d-%H%M%S)-$COMMIT
echo "== Version $COMMIT ($BRANCH) → $REL"

rsync -a --delete --exclude .git --exclude node_modules --exclude .next ./ "$REL/"
for f in .env .env.production.local; do
  [[ -f $BASE/shared/$f ]] && ln -sfn "$BASE/shared/$f" "$REL/web/$f"
done

cd "$REL/web"
npm ci --no-audit --no-fund
NODE_ENV=production npx next build

ln -sfn "$REL" $BASE/current
sudo /usr/bin/systemctl restart wich-intern
echo "== Läuft: $COMMIT"

# nur die letzten 3 Versionen behalten
ls -1d $BASE/releases/*/ | sort | head -n -3 | xargs -r rm -rf
