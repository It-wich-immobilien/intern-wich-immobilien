# Wich Intern on the Hostinger server (WICH-1.4, live since 25.11.2026)

How it fits together:
`https://intern.wich-immobilien.de` → Cloudflare (HTTPS, DNS) → Cloudflare Tunnel `wich-intern-server` →
Hostinger VPS (app on port 3100) → Supabase **wich-prod**. No web ports are open on the server.
Development happens on the laptop against Supabase **wich-dev**, which gets an anonymised copy of wich-prod every night.

Which window is which:
| Prompt | Where you are |
|---|---|
| `PS C:\…>` | PowerShell on the laptop |
| `wich@srv2189737:~$` | the server, over SSH |
| `root@srv2189737:~#` | the server as administrator (Hostinger Web Console only) |
| SQL (`select …`) | Supabase → SQL Editor in the browser |

---

## 1. Daily work: bring a new version live
1. Laptop: work on the branch **`dev`**, test with `npm run dev` (wich-dev). Never push directly to `main`.
2. Database changes (`supabase/migrations/00xx_….sql`), in the main folder on the laptop – **always before step 4**
   (new code asking for new columns against an old database fails with "column … does not exist"):
   ```
   npx supabase db push --remote                              # wich-dev (check the Target: line)
   npx supabase link --project-ref vjambrgvikpsfcamxnrc       # switch to wich-prod
   npx supabase db push --remote                              # wich-prod (check the Target: line)
   npx supabase link --project-ref znfbintkkbzwzcsaqcit       # switch back to wich-dev at once
   ```
3. Commit and push to `dev`. GitHub → pull request **`dev` → `main`** → **Create a merge commit** (not squash; first line starts with the ticket number). Keep working on `dev` afterwards.
4. Server:
   ```
   bash /opt/wich-intern/repo/deploy/update.sh
   ```
   Fetches `main`, installs, builds, and only switches over if everything worked (`== Läuft: <commit>`).
   The site stays up while it builds. Back to the previous version: `bash /opt/wich-intern/repo/deploy/update.sh --zurueck`.
5. **Urgent fix (hotfix):** branch `hotfix/<ticket>` (from `main` if the change stands alone, otherwise from `dev`), `npm run build`, migration to wich-prod first, pull request `hotfix/…` → `main` (merge commit), then step 4. **Right after:** `git checkout dev`, `git merge origin/main`, `git push`, and delete the hotfix branch on GitHub. Used first on 01.12.2026 for WICH-13.
   **Then automatically (since 27.11.2026):** every file in `doku-updates/` that is new or changed since the previous
   live version is synced into the wiki, oldest first (`== Doku: <date>`), and `deploy/dev-auffrischen.mjs` is copied
   to `~/umzug` if it changed. The last live commit is kept in `/opt/wich-intern/shared/live-commit`.
   Pages edited in the wiki are not overwritten ("KONFLIKT" → they wait under Freigaben). Skip the docs once: `--ohne-doku`.
   A line starting with `!!` means: do that step by hand, e.g. `cd /opt/wich-intern/current/web && npm run doku:sync -- <date>`.
5. **One-off, the first update with this new script:** the old script would replace itself while running, so fetch first:
   ```
   git -C /opt/wich-intern/repo fetch -q origin && git -C /opt/wich-intern/repo reset -q --hard origin/main
   bash /opt/wich-intern/repo/deploy/update.sh
   ```
   (From then on the script runs from a copy in `/tmp` and this is not needed.)

Check which migrations a project has (laptop, main folder): `npx supabase projects list` (● = linked project),
`npx supabase migration list --remote` (Local vs Remote). Without `--remote` the CLI looks for a local Docker database.

## 2. Checking the server
```
ssh wich@187.126.15.28
sudo systemctl status wich-intern                 # app running? (q to close)
sudo journalctl -u wich-intern -n 50 --no-pager   # last messages of the app
sudo systemctl restart wich-intern                # restart the app
readlink /opt/wich-intern/current                 # which commit is live
tail -20 /opt/wich-intern/shared/dev-auffrischen.log   # last nightly copy to wich-dev
tail -20 /opt/wich-intern/shared/wiki-uebersetzen.log  # wiki translation to English (Python, every 15 minutes, 0051)
python3 /opt/wich-intern/current/deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env --alle --limit 500  # redo all English wiki pages once (after a prompt change)
20 4 * * * flock -n /tmp/kennzahlen-meta-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/kennzahlen_meta.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/kennzahlen-meta.log 2>&1  # Meta figures for Anton (WICH-7.5), every night, last 28 days
35 4 * * * flock -n /tmp/kennzahlen-vibetrack-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/kennzahlen_vibetrack.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/kennzahlen-vibetrack.log 2>&1  # VibeTrack leads for Anton (WICH-7.5), every night, last 7 days
python3 /opt/wich-intern-dev/current/deploy/kennzahlen_meta.py --env /opt/wich-intern-dev/shared/.env --nur-bilder  # load the ad pictures now (otherwise they come with the nightly run, 0063)
50 4 * * * flock -n /tmp/onoffice-auftraege-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/onoffice_auftraege.py --env /opt/wich-intern-dev/shared/.env --onoffice-env /opt/wich-intern/shared/.env >> /opt/wich-intern-dev/shared/onoffice-auftraege.log 2>&1  # what became of the mandates, from onOffice, read only (WICH-7.5, 0067)
python3 /opt/wich-intern-dev/current/deploy/onoffice_auftraege.py --env /opt/wich-intern-dev/shared/.env --onoffice-env /opt/wich-intern/shared/.env --probe  # onOffice test: counts per status, saves nothing (dev has no onOffice keys: only the ONOFFICE_ lines are read from prod)
40 6 * * 1 flock -n /tmp/anton-woche-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/ki_team_dienst.py --env /opt/wich-intern-dev/shared/.env --anton-woche >> /opt/wich-intern-dev/shared/ki-team-dienst.log 2>&1  # Anton: weekly ad review, Mondays 06:40 (0064)
tail -20 /opt/wich-intern/shared/ki-team-dienst.log    # AI team run service (Python, every minute, WICH-7.4 / 0053)
```
Administrator tasks (rare): Hostinger hPanel → VPS → Manage → **Web Console** → user `root`, password from the password manager.

## 3. Where things are on the server
| Path | What |
|---|---|
| `/opt/wich-intern/repo` | Git clone (read-only deploy key "Hostinger-Server (nur lesen)" on GitHub) |
| `/opt/wich-intern/releases/` | the last 3 built versions |
| `/opt/wich-intern/current` | link to the running version |
| `/opt/wich-intern/shared/.env` | keys for wich-prod, onOffice, OpenRouter … (never in Git, chmod 600) |
| `/opt/wich-intern/shared/.env.production.local` | `SITE_URL`, `CRON_SECRET`, `PORT=3100`, `GITHUB_WEBHOOK_SECRET` |
| `/opt/wich-intern/shared/dev-auffrischen.env` | `DEV_DB_PW`, `PROD_DB_PW`, `DEV_SECRET_KEY` for the nightly copy |
| `/home/wich/umzug/` | `dev-auffrischen.mjs` (+ its packages `pg`, `@supabase/supabase-js`) |
| `/etc/systemd/system/wich-intern.service` | the app service (from `deploy/wich-intern.service`) |

## 4. Nightly copy wich-prod → wich-dev (anonymised)
- crontab of `wich` (`crontab -l`):
  ```
  15 3 * * * cd /home/wich/umzug && /usr/bin/node dev-auffrischen.mjs --ja >> /opt/wich-intern/shared/dev-auffrischen.log 2>&1
  */15 * * * * /usr/bin/python3 /opt/wich-intern/current/deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env >> /opt/wich-intern/shared/wiki-uebersetzen.log 2>&1
  7-59/15 * * * * /usr/bin/python3 /opt/wich-intern-dev/current/deploy/wiki_uebersetzen.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/wiki-uebersetzen.log 2>&1
  * * * * * flock -n /tmp/ki-team-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/ki_team_dienst.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/ki-team-dienst.log 2>&1
  (prod later: same line with /opt/wich-intern and /tmp/ki-team.lock – the team stays off until an admin switches it on)
  ```
- Copied as is: wiki, WICH/IDEE tickets, commits. Anonymised: IT/AUF tickets, confidential tickets.
  Not copied: ticket files, notes, AI chats, notifications, onOffice copy, accounts/roles.
- Run by hand: `cd ~/umzug && node dev-auffrischen.mjs` (preview) / `… --ja`.
- New version of the script: after the server update `cp /opt/wich-intern/current/deploy/dev-auffrischen.mjs ~/umzug/`
  (or from the laptop: `scp deploy\dev-auffrischen.mjs wich@187.126.15.28:~/umzug/`). Since 0041 it also anonymises
  cause/solution of IT tickets.
- After changing a database password, rewrite the secrets file (on the server, hidden input):
  ```
  read -s -p "wich-dev Datenbank-Passwort: " A; echo
  read -s -p "wich-prod Datenbank-Passwort: " B; echo
  read -s -p "wich-dev Secret key: " C; echo
  printf 'DEV_DB_PW=%s\nPROD_DB_PW=%s\nDEV_SECRET_KEY=%s\n' "$A" "$B" "$C" > /opt/wich-intern/shared/dev-auffrischen.env
  chmod 600 /opt/wich-intern/shared/dev-auffrischen.env
  unset A B C
  ```

## 5. Setting up a server from scratch (what was done on 25.11.2026)
1. Hostinger: VPS KVM 2, Germany, plain **Ubuntu 26.04 LTS** (no panel, no extras), root password in the
   password manager, SSH key of the laptop (`ssh-keygen -t ed25519`, public part `id_ed25519.pub`).
2. Laptop: `scp -r deploy root@<ip>:/root/`, then `ssh root@<ip>` and `bash /root/deploy/server-setup.sh`
   (user `wich`, key-only SSH, no root over SSH, firewall SSH only, automatic security updates, Node 24,
   cloudflared, service `wich-intern`). Test `ssh wich@<ip>` in a **second** window before closing the first, then `reboot`.
3. Deploy key: on the server `ssh-keygen -t ed25519 -C "wich-server-deploy" -f ~/.ssh/github_deploy -N ""`,
   `~/.ssh/config` with `Host github.com / IdentityFile ~/.ssh/github_deploy / IdentitiesOnly yes`;
   public part into GitHub → Settings → Deploy keys (write access **off**).
   `git clone git@github.com:It-wich-immobilien/intern-wich-immobilien.git /opt/wich-intern/repo`
4. Secrets: `scp web\.env` and `web\.env.production.local` to `/opt/wich-intern/shared/`, `chmod 600`,
   remove Windows line endings (`sed -i 's/\r$//' …`), Supabase lines to wich-prod (nano).
5. `bash /opt/wich-intern/repo/deploy/update.sh`, check `sudo systemctl status wich-intern` and
   `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3100/anmelden` (200).
6. Tunnel: Cloudflare → Networking → Tunnels → Create → Cloudflared → name → Debian 64-bit. Token into a
   file via `read -s`, then in the Web Console as root `cloudflared service install "$(cat <file>)"` and delete the file.
   Route: subdomain `intern`, domain `wich-immobilien.de`, service URL `http://localhost:3100`
   (creates the DNS record itself). An existing route for the same name must be removed first.

## 6. A new Supabase project (what wich-prod needed)
Region Frankfurt. Then: `db push --remote` (all migrations), Authentication → URL Configuration (Site URL +
redirect `https://intern.wich-immobilien.de/**`), **SMTP (Brevo) first, then the German templates**
(`supabase/email-vorlagen/`), Sign In / Providers like wich-dev (confirm e-mail, password min. 12),
Multi-Factor TOTP, Auth Hooks → **Before User Created** → `public.hook_before_user_created` (not "Send Email"),
admin account (Users → Add user, auto confirm), colleagues with `npm run team:anlegen` on the server.
Table permissions are not granted automatically in new projects; migration 0035 sets them like wich-dev.

## 7. Cloudflare and DNS
- DNS for wich-immobilien.de at Cloudflare since 22.11.2026 (25 records, all "DNS only" except `intern`).
- Emergency: ALL-INKL members area → wich-immobilien.de → Change nameservers → `ns5.kasserver.com`.
- Never copy DNS lists with browser translation switched on.
- Certificate warning right after a switch: stale DNS cache (`chrome://net-internals/#dns` → Clear host cache, wait a few minutes).

## 8. GitHub webhook (commits on tickets) – set up 27.11.2026
Repository → Settings → Webhooks: `https://intern.wich-immobilien.de/api/github`, `application/json`,
secret = `GITHUB_WEBHOOK_SECRET` (in `.env.production.local` and the password manager, entry
"GitHub Webhook Secret Wich Intern"), push events only, SSL verification on.
- Every push (any branch) links commits to all ticket numbers in the **first line** of the message, in wich-prod, within seconds.
- Check: Webhooks → the hook → Recent Deliveries (green = ok; 401 = secret differs; 404 = secret missing on the server).
  Missed deliveries: Redeliver.
- New secret: `echo "GITHUB_WEBHOOK_SECRET=$(openssl rand -hex 32)" >> /opt/wich-intern/shared/.env.production.local`,
  `sudo systemctl restart wich-intern`, then paste the same value in GitHub (never in a chat).
- Old commits (one-off, done 27.11.2026; repeating is harmless):
  ```
  git -C /opt/wich-intern/repo fetch --quiet origin
  cd /opt/wich-intern/current/web && GIT_DIR=/opt/wich-intern/repo/.git node scripts/commits-import.mjs
  ```
- wich-dev gets the links with the nightly copy (or on the laptop: `cd web && npm run commits:import`).

## 9. AI agents in operation (Felix, Lena)
- Daily stand-up: the server calls `/api/cron` every 5 minutes; from 9:00 (German time) the first call creates the
  day's stand-up (table `ai_standups`, once per day). Log line: `Scheduled job: Daily Stand-up der KI-Agenten erstellt`
  (`sudo journalctl -u wich-intern --since today | grep -i stand-up`).
- Needs `SUPABASE_SECRET_KEY` (already in `/opt/wich-intern/shared/.env`) and the OpenRouter key; without AI the
  stand-up is written from the numbers only.
- Agent pictures are in `web/public/agenten/` (reachable without login – only AI-generated, harmless images).

## 10. Test version for Niclas (since 27.11.2026)
`https://intern-dev.wich-immobilien.de` → same tunnel `wich-intern-server` → `http://localhost:3200` → service
**`wich-intern-dev`** (branch **`dev`**, Supabase **wich-dev**: anonymised copy of prod + test accounts, reset every night).
Same login rules (password + authenticator). Every page shows a **yellow "Testversion" bar** and "TEST ·" in the tab (whenever the app is not connected to wich-prod, see `web/src/lib/stage.ts`). Address `intern-dev.…` (one level) so Cloudflare's free certificate covers it.

| Path | What |
|---|---|
| `/opt/wich-intern-dev/repo` | own clone, branch `dev` |
| `/opt/wich-intern-dev/current` | running test version |
| `/opt/wich-intern-dev/shared/.env` | wich-dev keys (copy of the laptop's `web/.env` + `web/.env.local`), **no onOffice keys** – so no customer data ever lands in wich-dev |
| `/opt/wich-intern-dev/shared/.env.production.local` | `SITE_URL=https://intern-dev.wich-immobilien.de`, `PORT=3200`, own `CRON_SECRET` |

- Bring `dev` to the test version (after `git push` to `dev`): `bash /opt/wich-intern-dev/repo/deploy/update.sh --dev`
  (no doc sync – its wiki comes from prod every night; back: `… update.sh --dev --zurueck`).
- Check: `sudo systemctl status wich-intern-dev`, `sudo journalctl -u wich-intern-dev -n 50 --no-pager`.
- Its cron runs note reminders and the stand-up against wich-dev; onOffice stays off (no keys).
- Accounts: wich-dev has its own. New person: wich-dev → SQL Editor:
  `insert into public.allowed_emails (email, full_name, roles) values ('<e-mail>', '<Name>', '{everyone,management}') on conflict do nothing;`
  then the person registers at `https://intern-dev.wich-immobilien.de/registrieren` and sets up the authenticator.
- Supabase wich-dev → Authentication → URL Configuration: **Site URL `https://intern-dev.wich-immobilien.de`** (the e-mail
  templates build links from the Site URL – so reset/sign-up links of wich-dev open the test version; the same password
  then works on the laptop too, same database). Redirect URLs: `http://localhost:3000/**` and `https://intern-dev.wich-immobilien.de/**`.
- One-off setup (done 27.11.2026): `deploy/dev-instanz-setup.sh` as root (folder, service, sudoers), clone, env files, `update.sh --dev`, tunnel route.

