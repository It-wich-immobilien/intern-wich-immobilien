# deploy/ – Wich Intern auf dem Hostinger-Server

| Datei | Wofür |
|---|---|
| `server-setup.sh` | Einmalige Grundeinrichtung (als root): Benutzer `wich`, nur SSH-Schlüssel, Firewall, Sicherheitsupdates, Node.js 24, cloudflared, Dienst `wich-intern` |
| `wich-intern.service` | Dienst: startet Wich Intern mit dem Server und nach einem Absturz neu |
| `update.sh` | Neue Version einspielen (als `wich`): holen, bauen, erst dann umschalten. `--zurueck` = vorige Version |

Server: Hostinger KVM 2, Ubuntu 26.04 LTS, IP 187.126.15.28. Anmelden nach der Einrichtung: `ssh wich@187.126.15.28`.
Geheimnisse (`.env`, `.env.production.local`) liegen nur auf dem Server in `/opt/wich-intern/shared/`, nie im Git.
