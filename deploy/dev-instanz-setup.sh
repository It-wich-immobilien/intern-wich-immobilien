#!/usr/bin/env bash
# Test-Version auf dem Server einrichten (einmalig, 27.11.2026) – als root in der Hostinger Web Console:
#   bash /opt/wich-intern/repo/deploy/dev-instanz-setup.sh
# Legt /opt/wich-intern-dev an, installiert den Dienst wich-intern-dev (Port 3200) und erlaubt "wich",
# ihn neu zu starten. Danach als wich: Repo klonen, Einstellungen anlegen, update.sh --dev (siehe SERVER-SETUP.md 10).
set -euo pipefail
[[ $(id -u) == 0 ]] || { echo "Bitte als root ausführen (Hostinger Web Console)."; exit 1; }

echo "== Ordner /opt/wich-intern-dev"
install -d -o wich -g wich /opt/wich-intern-dev /opt/wich-intern-dev/releases /opt/wich-intern-dev/shared

echo "== Dienst wich-intern-dev"
install -m 644 "$(dirname "$0")/wich-intern-dev.service" /etc/systemd/system/wich-intern-dev.service
systemctl daemon-reload
systemctl enable wich-intern-dev
cat > /etc/sudoers.d/wich-intern-dev <<'SUDO'
wich ALL=(root) NOPASSWD: /usr/bin/systemctl restart wich-intern-dev, /usr/bin/systemctl status wich-intern-dev, /usr/bin/journalctl -u wich-intern-dev *
SUDO
chmod 440 /etc/sudoers.d/wich-intern-dev
visudo -cf /etc/sudoers.d/wich-intern-dev

echo
echo "Fertig. Weiter als wich (SSH): siehe SERVER-SETUP.md, Abschnitt 10."
