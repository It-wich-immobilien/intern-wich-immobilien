# Wich Intern as a server – on our computer now, on a VPS later (WICH-1.4)

Setup: the app runs on our Windows computer with `npm run server`. Cloudflare only does the domain:
DNS for wich-immobilien.de (Free plan) and a Cloudflare Tunnel (free) that connects
`https://intern.wich-immobilien.de` to this computer. No router ports are opened, Cloudflare provides HTTPS.
Database stays Supabase wich-dev. Costs: none.

Important: Wich Intern is only reachable while this computer is on, awake and online.

---

## 0. Only if you already applied the Cloudflare ZIP (Cloudflare step 1)
In `web/`:
- delete `src/middleware.ts`, `open-next.config.ts`, `wrangler.jsonc`, `cloudflare-worker.mjs`
- `npm uninstall @opennextjs/cloudflare wrangler`
- remove the `"preview"` and `"deploy"` lines from package.json and the `# Cloudflare` lines from `.gitignore`
- this ZIP brings `src/proxy.ts` back

## A. Project
1. Copy the ZIP over the project (same file names).
2. `web/package.json` – **add** this line inside `"scripts"` (keep the others; mind the comma):
   ```
   "server": "node scripts/server.mjs",
   ```
3. Create the file `web/.env.production.local` (only on this computer, never in Git):
   ```
   SITE_URL=https://intern.wich-immobilien.de
   CRON_SECRET=
   PORT=3100
   ```
   `CRON_SECRET`: generate a 64-character random password in the password manager, save it there as
   "Wich Intern dev – CRON_SECRET", paste it after the `=`.
   The rest (Supabase, onOffice, OpenRouter, Brevo) is read from `web/.env` as before.
4. `git status` must **not** list `.env.production.local`. If it does, add this line to `web/.gitignore`:
   ```
   .env*.local
   ```
5. Start: `npm run server` (in `web/`). The first build takes a few minutes, then:
   `Starting on http://localhost:3100`. Open http://localhost:3100 and sign in.
   `npm run dev` (port 3000) keeps working at the same time for development.

## B. DNS of wich-immobilien.de to Cloudflare (with Niclas, at a quiet time)
Only the "phone book" moves. Domain, mailboxes and website stay at ALL-INKL.
1. Write down every record: ALL-INKL KAS → Tools → DNS-Einstellungen → wich-immobilien.de → Bearbeiten
   (A, AAAA, CNAME, **MX**, **TXT: SPF, DKIM, DMARC, verifications**, SRV, autodiscover).
2. Cloudflare → Add a domain → `wich-immobilien.de` → **Free** plan → quick scan.
3. Compare line by line, add what is missing (DKIM often is). Set **every** record to **DNS only (grey cloud)**.
4. DNSSEC on at ALL-INKL? Switch it off there first, wait 24 h.
5. ALL-INKL members area → Domainverwaltung → Domainliste → wich-immobilien.de → Bearbeiten →
   **Nameserver ändern** → the two Cloudflare names. Option missing → send them to ALL-INKL support.
6. Wait for **Active** in Cloudflare. Then test at once: e-mail to and from @wich-immobilien.de (also to an
   outside address), the website. Problem → compare records; last resort: set the ALL-INKL name servers back.

## C. Cloudflare Tunnel (this computer ↔ intern.wich-immobilien.de)
1. Install: terminal → `winget install --id Cloudflare.cloudflared`
2. Cloudflare dashboard → **Zero Trust** → Networks → **Tunnels** → Create a tunnel → **Cloudflared** →
   name `wich-intern` → environment **Windows**. (Zero Trust may ask you to pick a plan: choose **Free**.)
3. Copy the shown command `cloudflared.exe service install <long token>` and run it in a terminal
   **as administrator**. The token is a key: save it only in the password manager.
   The tunnel now runs as a Windows service and starts with Windows.
4. Next → **Public hostname**: subdomain `intern`, domain `wich-immobilien.de`,
   service type **HTTP**, URL `localhost:3100` → Save.
5. Supabase wich-dev → Authentication → URL Configuration → Redirect URLs → add
   `https://intern.wich-immobilien.de/**` (keep the localhost entries).
6. Test from a phone (mobile data, not the office Wi-Fi): https://intern.wich-immobilien.de – sign in
   with authenticator code, dashboard, calendar, a property with a PDF, wiki, KI-Chat with voice, a task
   with a screenshot, "Passwort vergessen" (link must point to intern.wich-immobilien.de).

## D. Daily use
- **Update to a new version:** in the server window `Ctrl + C`, then `npm run server`.
  The app is offline during the build (a few minutes) – do it when nobody is working.
- **Quick restart without building:** `npm run server -- --no-build`
- **Scheduled job:** runs every 5 minutes inside `npm run server` (note reminders, onOffice copy every 15 min).
  The window shows a line when reminders were sent or onOffice was copied, and a line if something failed.
- **After a Windows restart:** open a terminal in `web/` and run `npm run server` again (the tunnel starts by itself).
- **Computer settings:** Settings → System → Power: when plugged in, **never** sleep. Windows Update:
  set active hours, so it does not restart during the day.

## Later: move to the VPS (Hostinger, Germany, Ubuntu 24.04)
Same command with `--pull` (`npm run server -- --pull` fetches the newest code first), started
automatically by the system instead of by hand; the tunnel moves to the VPS (same hostname, nothing changes for
colleagues). Separate guide when we get there.

## E. Commits on tickets (GitHub webhook)
1. Add one line to `web/.env.production.local` (64 random characters; save in the password manager as "Wich Intern – GITHUB_WEBHOOK_SECRET"):
   ```
   GITHUB_WEBHOOK_SECRET=
   ```
   Then restart `npm run server`.
2. GitHub → repository → **Settings → Webhooks → Add webhook**:
   - Payload URL: `https://intern.wich-immobilien.de/api/github`
   - Content type: `application/json`
   - Secret: the same value as above
   - Events: **Just the push event**
   - Active: on → **Add webhook**. GitHub sends a "ping" right away; under "Recent Deliveries" it must show a green tick (200).
3. Import older commits once (in `web/`): `npm run commits:import`
4. If the computer was off: GitHub does not resend missed pushes by itself. Use **Redeliver** in "Recent Deliveries", or run `npm run commits:import` again (duplicates are skipped).
