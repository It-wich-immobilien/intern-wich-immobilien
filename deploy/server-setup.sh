#!/usr/bin/env bash
# Wich Intern – Grundeinrichtung des Hostinger-Servers (Ubuntu 26.04 LTS). Einmal als root ausführen:
#   bash server-setup.sh
# Macht: Benutzer "wich", Anmeldung nur mit SSH-Schlüssel, Firewall (nur SSH), automatische Sicherheitsupdates,
# Node.js 24 (LTS), Git, cloudflared, Ordner /opt/wich-intern, Dienst "wich-intern" (noch nicht gestartet).
set -euo pipefail

if [[ $EUID -ne 0 ]]; then echo "Bitte als root ausführen."; exit 1; fi
if [[ ! -s /root/.ssh/authorized_keys ]]; then
  echo "Abbruch: /root/.ssh/authorized_keys ist leer – erst den SSH-Schlüssel hinterlegen, sonst sperrst du dich aus."; exit 1
fi

echo "== Pakete aktualisieren"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg git ufw unattended-upgrades rsync

echo "== Zeitzone"
timedatectl set-timezone Europe/Berlin

echo "== Benutzer wich (gleicher SSH-Schlüssel wie root)"
id wich >/dev/null 2>&1 || adduser --disabled-password --gecos "Wich Intern" wich
install -d -m 700 -o wich -g wich /home/wich/.ssh
install -m 600 -o wich -g wich /root/.ssh/authorized_keys /home/wich/.ssh/authorized_keys

echo "== SSH: nur Schlüssel, kein root-Login"
cat > /etc/ssh/sshd_config.d/10-wich.conf <<'SSH'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
SSH
sshd -t   # Konfiguration prüfen, bevor sie gilt
systemctl restart ssh || systemctl restart sshd || true   # bestehende Verbindung bleibt offen

echo "== Firewall: nur SSH von außen (Wich Intern läuft über den Cloudflare Tunnel, keine offenen Web-Ports)"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw --force enable

echo "== Automatische Sicherheitsupdates"
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== Node.js 24 (LTS)"
if ! command -v node >/dev/null || [[ "$(node -v)" != v24* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "== cloudflared"
if ! command -v cloudflared >/dev/null; then
  mkdir -p --mode=0755 /usr/share/keyrings
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" > /etc/apt/sources.list.d/cloudflared.list
  apt-get update -y && apt-get install -y cloudflared
fi
cloudflared --version

echo "== Ordner /opt/wich-intern"
install -d -o wich -g wich /opt/wich-intern /opt/wich-intern/releases /opt/wich-intern/shared

echo "== Dienst wich-intern"
install -m 644 "$(dirname "$0")/wich-intern.service" /etc/systemd/system/wich-intern.service
systemctl daemon-reload
systemctl enable wich-intern
# wich darf den Dienst neu starten und den Status sehen – sonst nichts
cat > /etc/sudoers.d/wich-intern <<'SUDO'
wich ALL=(root) NOPASSWD: /usr/bin/systemctl restart wich-intern, /usr/bin/systemctl status wich-intern, /usr/bin/journalctl -u wich-intern *
SUDO
chmod 440 /etc/sudoers.d/wich-intern
visudo -cf /etc/sudoers.d/wich-intern

echo
echo "Fertig. Ab jetzt anmelden mit:  ssh wich@<server-ip>   (root-Anmeldung ist aus)"
