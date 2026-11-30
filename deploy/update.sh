#!/usr/bin/env bash
# Neue Version von Wich Intern einspielen – als Benutzer "wich" auf dem Server:
#   bash /opt/wich-intern/repo/deploy/update.sh            (Branch aus BRANCH, Standard: main)
#   BRANCH=wich-3-ticketsystem bash /opt/wich-intern/repo/deploy/update.sh
#   bash /opt/wich-intern/repo/deploy/update.sh --ohne-doku   (Wiki-Doku diesmal nicht abgleichen)
#   bash /opt/wich-intern-dev/repo/deploy/update.sh --dev      (Test-Version: Branch dev → intern-dev, wich-dev)
# Ablauf: Code holen → in neuen Ordner kopieren → Pakete + Bauen → erst wenn alles klappt umschalten und neu
# starten. Schlägt das Bauen fehl, läuft die alte Version einfach weiter. Die letzten 3 Versionen bleiben liegen
# (zurück: bash update.sh --zurueck).
# Danach automatisch (seit 27.11.2026): jede Doku-Datei in doku-updates/, die seit der vorigen Live-Version neu
# oder geändert ist, wird ins Wiki übernommen (doku:sync, älteste zuerst) – und deploy/dev-auffrischen.mjs nach
# ~/umzug kopiert, falls geändert. Im Wiki bearbeitete Seiten werden nicht überschrieben (→ Freigaben).
set -euo pipefail

# Live (Standard) oder Test-Version (--dev, seit 27.11.2026): eigener Ordner, Branch, Dienst
DEV=0; BACK=0; NODOC=0
for a in "$@"; do
  case "$a" in
    --dev) DEV=1 ;;
    --zurueck) BACK=1 ;;
    --ohne-doku) NODOC=1 ;;
  esac
done
if [[ $DEV == 1 ]]; then
  BASE=/opt/wich-intern-dev; BRANCH="${BRANCH:-dev}"; SERVICE=wich-intern-dev
  NODOC=1 # Wiki der Test-Version kommt jede Nacht aus wich-prod
else
  BASE=/opt/wich-intern; BRANCH="${BRANCH:-main}"; SERVICE=wich-intern
fi

# Das Skript liegt im Git-Ordner, der gleich aktualisiert wird – darum aus einer Kopie laufen lassen
if [[ "${WICH_UPDATE_COPY:-}" != "1" ]]; then
  cp "$0" "/tmp/$SERVICE-update.sh"
  WICH_UPDATE_COPY=1 exec bash "/tmp/$SERVICE-update.sh" "$@"
fi

if [[ $BACK == 1 ]]; then
  prev=$(ls -1d $BASE/releases/*/ | sort | tail -n 2 | head -n 1)
  [[ -z "$prev" ]] && { echo "Keine ältere Version vorhanden."; exit 1; }
  ln -sfn "$prev" $BASE/current
  sudo /usr/bin/systemctl restart $SERVICE
  echo "Zurück auf: $prev"; exit 0
fi

# Welche Version läuft gerade? (für den Doku-Abgleich)
PREV=""
if [[ -f $BASE/shared/live-commit ]]; then
  PREV=$(cat $BASE/shared/live-commit)
elif [[ -e $BASE/current ]]; then
  PREV=$(basename "$(readlink -f $BASE/current)" | sed 's/.*-//')   # Ordnername endet auf -<commit>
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
sudo /usr/bin/systemctl restart $SERVICE
echo "== Läuft: $COMMIT"

# ---------- Doku und Hilfsskripte nachziehen ----------
cd $BASE/repo
if [[ -n "$PREV" ]] && git cat-file -e "$PREV^{commit}" 2>/dev/null; then
  if [[ $NODOC == 1 ]]; then
    echo "== Doku: übersprungen"
  else
    DOCS=$(git diff --name-only --diff-filter=AM "$PREV" HEAD -- doku-updates/ | grep '\.json$' | sort || true)
    if [[ -z "$DOCS" ]]; then
      echo "== Doku: keine neuen Doku-Dateien"
    else
      for f in $DOCS; do
        name=$(basename "$f" .json)
        echo "== Doku: $name"
        (cd "$REL/web" && npm run --silent doku:sync -- "$name") || echo "!! Doku $name fehlgeschlagen – später von Hand: cd $BASE/current/web && npm run doku:sync -- $name"
      done
    fi
  fi
  if [[ $DEV == 0 ]] && ! git diff --quiet "$PREV" HEAD -- deploy/dev-auffrischen.mjs; then
    mkdir -p "$HOME/umzug" && cp deploy/dev-auffrischen.mjs "$HOME/umzug/" && echo "== dev-auffrischen.mjs nach ~/umzug kopiert"
  fi
else
  echo "!! Vorige Version unbekannt – Doku bitte von Hand: cd $BASE/current/web && npm run doku:sync -- <datum>"
fi
git rev-parse HEAD > $BASE/shared/live-commit

# nur die letzten 3 Versionen behalten
ls -1d $BASE/releases/*/ | sort | head -n -3 | xargs -r rm -rf
