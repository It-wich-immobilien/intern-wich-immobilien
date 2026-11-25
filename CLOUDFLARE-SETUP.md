# Cloudflare setup – wich-dev (WICH-1.4, Cloudflare step 1)

Goal: Wich Intern (test system, Supabase wich-dev) runs on Cloudflare Workers at
`https://intern-dev.wich-immobilien.de`. Every push to the branch builds and deploys by itself.

Order: A and B today (app on a `*.workers.dev` test address). C (DNS move) is planned separately,
because it touches e-mail and the website. D afterwards.

---

## A. In the project (your laptop)

1. Copy the ZIP over the project (same file names). **Delete `web/src/proxy.ts`** – it is replaced by
   `web/src/middleware.ts`. If both exist, the build fails.
2. In `web/`:
   ```
   npm i @opennextjs/cloudflare@latest
   npm i -D wrangler@latest
   ```
3. `web/package.json` – **add** these two lines inside `"scripts"` (keep the existing ones; mind the commas):
   ```
   "preview": "opennextjs-cloudflare build && opennextjs-cloudflare preview",
   "deploy": "opennextjs-cloudflare build && opennextjs-cloudflare deploy",
   ```
4. `web/.gitignore` – **add** at the end:
   ```
   # Cloudflare
   .open-next
   .wrangler
   .dev.vars
   ```
5. Check that nothing broke: `npm run build`. A note that "middleware" is deprecated is expected.
   (Do not run `npm run preview`/`deploy` on Windows – the Cloudflare build runs at Cloudflare.)
6. Commit and push to `wich-3-ticketsystem`.

## B. Cloudflare account (dashboard: dash.cloudflare.com, company account)

1. **Plan:** Workers & Pages → Plans → **Workers Paid** ($5/month, approved by Niclas).
2. **Connect the repository:** Workers & Pages → Create → **Import a repository** → GitHub
   (allow access only to this one repository) → choose the repo.
   - Project name: `wich-intern-dev` (must be exactly the `name` in `wrangler.jsonc`)
   - Production branch: `wich-3-ticketsystem` (later: the branch we are working on, or `main`)
   - Root directory: `web`
   - Build command: `npx opennextjs-cloudflare build`
   - Deploy command: `npx opennextjs-cloudflare deploy`
   - **Build variables** (Advanced settings → Build variables):
     - `NODE_VERSION` = `22`
     - `NEXT_PUBLIC_SUPABASE_URL` = (same as in `web/.env`)
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = (same as in `web/.env`)
   - Save and deploy. The first build may run before the keys exist – that is fine.
3. **Keys** (Worker `wich-intern-dev` → Settings → Variables and Secrets → Add → type **Secret**).
   Copy every name from `web/.env` with its value from the password manager, at least:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (also needed at run time)
   - `SUPABASE_SECRET_KEY`
   - `ONOFFICE_API_TOKEN`, `ONOFFICE_API_SECRET` (and `ONOFFICE_API_URL` if it is in `.env`)
   - `OPENROUTER_API_KEY` and all other `OPENROUTER_*` lines, `VOICE_LANGUAGES` if set
   - `BREVO_API_KEY`, `MAIL_FROM`
   - `SITE_URL` = for now the test address shown on the Worker page,
     e.g. `https://wich-intern-dev.<account>.workers.dev`
   - `CRON_SECRET` = **new**: generate a 64-character random password in the password manager,
     save it there as "Wich Intern dev – CRON_SECRET". Never in `.env` on GitHub, never in chat.
   Then: Deployments → **Retry / redeploy** the last build so the app sees the keys.
4. **Supabase wich-dev** → Authentication → URL Configuration → Redirect URLs → add
   `https://wich-intern-dev.<account>.workers.dev/**` (keep the localhost entries).
5. **Test on the workers.dev address:** sign in + authenticator code, dashboard, calendar, a property
   with files (open a PDF), wiki, KI-Chat (a question + voice), create a task with a screenshot,
   "Passwort vergessen" e-mail (link must point to the workers.dev address).
6. **Scheduled job:** Worker → Settings → Triggers shows `*/5 * * * *`. After 5–10 minutes:
   Worker → Logs (Observability) – no `[cron]` errors; Admin → Systemstatus shows a fresh onOffice time
   without anyone opening a page. Test a note reminder: set "Erinnern am" 2 minutes ahead, close the app,
   the bell has it afterwards.

## C. Move DNS of wich-immobilien.de to Cloudflare (with Niclas, at a quiet time)

This moves **all** name records of the domain (website, e-mail) from ALL-INKL to Cloudflare. The domain
itself, the e-mail boxes and the website stay at ALL-INKL – only the "phone book" moves. Done wrong,
e-mail stops arriving, so we copy carefully and check before switching.

1. **Write down the current records:** ALL-INKL KAS → Tools → DNS-Einstellungen → wich-immobilien.de →
   Bearbeiten. Screenshot / note every line: A, AAAA, CNAME, **MX**, **TXT (SPF, DKIM, DMARC, Google/
   Microsoft/Brevo verifications)**, SRV, autodiscover/autoconfig, subdomains.
2. Cloudflare → Add a domain → `wich-immobilien.de` → **Free** plan (for the domain; Workers Paid is separate)
   → quick scan.
3. **Compare** Cloudflare's list with step 1 line by line. Add what is missing (DKIM often is: e.g.
   `kas202xxxx._domainkey`). Set **every** record to **DNS only (grey cloud)** – so the website and mail
   behave exactly as before. Only the Wich Intern address will run through Cloudflare.
4. If DNSSEC is switched on at ALL-INKL: switch it off there first and wait 24 h.
5. **Switch the name servers:** ALL-INKL members area → Domainverwaltung → Domainliste → wich-immobilien.de
   → Bearbeiten → **Nameserver ändern** → the two names Cloudflare shows (`xxx.ns.cloudflare.com`).
   If the option is missing, send the two names to ALL-INKL support via the members area.
6. Wait until Cloudflare shows the domain as **Active** (minutes to a few hours; e-mail from Cloudflare).
7. **Check immediately:** send an e-mail to and from an @wich-immobilien.de address (inside and outside,
   e.g. to a Gmail address), open the website, test "Passwort vergessen" in Wich Intern (Brevo).
   If something fails: compare records again; as a last resort set the ALL-INKL name servers back.

## D. Company address for wich-dev

1. `web/wrangler.jsonc`: put a comma after `"keep_vars": true` and remove the `//` in front of the three
   `"routes"` lines. Commit and push → the build adds `intern-dev.wich-immobilien.de` with certificate.
2. Worker → Settings → Variables and Secrets: `SITE_URL` = `https://intern-dev.wich-immobilien.de`, redeploy.
3. Supabase wich-dev → URL Configuration: Redirect URLs add `https://intern-dev.wich-immobilien.de/**`;
   Site URL = `https://intern-dev.wich-immobilien.de`.
4. Test again (sign in, MFA, e-mail links, files, KI-Chat, scheduled job).
5. Afterwards the workers.dev address can be switched off: Worker → Settings → Domains & Routes →
   workers.dev → Disable (so only the company address is used).

---

**Good to know**
- Logs: Worker → Logs. Our own messages start with `[cron]`, `[onOffice-Abgleich]`, `[notizen]`.
- Costs: Workers Paid $5/month includes 10 million requests and 30 million CPU-ms – far more than we need.
- `npm run dev` on the laptop works as before.
- wich-prod later: a second Worker `wich-intern` with its own keys and Supabase wich-prod (WICH-1.4).
