# Supabase: E-Mail-Vorlagen und URL-Einstellungen

Gilt für das Projekt **wich-dev** (später genauso für das Live-Projekt, mit der echten Adresse).

## 1. URL Configuration
Supabase → **Authentication → URL Configuration**

| Feld | Wert (Entwicklung) |
|---|---|
| Site URL | `http://localhost:3000` |
| Redirect URLs | `http://localhost:3000/**` |

## 2. Vorlage „Confirm signup“
Supabase → **Authentication → Emails → Templates → Confirm signup**

**Subject:**
```
Bitte bestätige deine E-Mail-Adresse – Wich Intern
```

**Body (Source):**
```html
<h2>E-Mail-Adresse bestätigen</h2>
<p>Hallo,</p>
<p>bitte bestätige deine E-Mail-Adresse für <strong>Wich Intern</strong>, die interne Plattform der Wich Immobilien GmbH.</p>
<p><a href="{{ .SiteURL }}/auth/bestaetigen?token_hash={{ .TokenHash }}&type=email&next=/">E-Mail-Adresse bestätigen</a></p>
<p>Wenn du dich nicht registriert hast, kannst du diese E-Mail ignorieren.</p>
<hr>
<p style="color:#666;font-size:12px">Please confirm your email address for Wich Intern using the link above.</p>
```

## 3. Vorlage „Reset password“
Supabase → **Authentication → Emails → Templates → Reset password**

**Subject:**
```
Neues Passwort festlegen – Wich Intern
```

**Body (Source):**
```html
<h2>Neues Passwort festlegen</h2>
<p>Hallo,</p>
<p>du hast ein neues Passwort für <strong>Wich Intern</strong> angefordert.</p>
<p><a href="{{ .SiteURL }}/auth/bestaetigen?token_hash={{ .TokenHash }}&type=recovery&next=/passwort-neu">Neues Passwort festlegen</a></p>
<p>Wenn du das nicht warst, kannst du diese E-Mail ignorieren. Dein Passwort bleibt unverändert.</p>
<hr>
<p style="color:#666;font-size:12px">Use the link above to set a new password for Wich Intern. If you did not request this, ignore this email.</p>
```

## 4. Passwort-Regeln
Supabase → **Authentication → Sign In / Providers → Email**
- **Minimum password length:** `12`

## Warum die Links so aussehen
Der Link führt zur Seite `/auth/bestaetigen` in unserer App. Dort klickt die Person auf einen Button,
erst dann wird das Einmal-Token bei Supabase eingelöst.

Grund: E-Mail-Sicherheitsfilter (z. B. Microsoft Defender) öffnen jeden Link automatisch, bevor
die Person ihn sieht. Würde schon das Öffnen den Link einlösen, wäre er beim echten Klick
bereits verbraucht („Link ungültig“). Filter klicken keine Buttons – deshalb der Zwischenschritt.

## 5. Absender (SMTP) – über Brevo
Supabase → **Authentication → Emails → SMTP Settings** – gilt **pro Projekt**.

| Feld | Wert |
|---|---|
| Sender email | `it@wich-immobilien.de` (in Brevo als Absender bestätigt) |
| Sender name | `Wich Intern` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | SMTP-Login aus Brevo (Settings → SMTP & API) |
| Password | SMTP-Schlüssel aus Brevo (im Passwort-Manager) |

### Brevo-Einstellungen (wichtig)
- **Settings → Security → Authorized IPs:** Blockierung für **SMTP keys deaktiviert**
  (Supabase sendet von wechselnden IP-Adressen; sonst Fehler `525 Unauthorized IP address`).
  Blockierung für **API keys bleibt aktiv**.
- **Domain `wich-immobilien.de` authentifiziert** (17.11.2026). DNS bei ALL-INKL:
  - TXT `@` → `brevo-code:…`
  - CNAME `brevo1._domainkey` → `b1.wich-immobilien-de.dkim.brevo.com`
  - CNAME `brevo2._domainkey` → `b2.wich-immobilien-de.dkim.brevo.com`
  - `_dmarc` ergänzt um `rua=mailto:rua@dmarc.brevo.com` (vorher `v=DMARC1; p=none;`).
    Rückgängig: Wert wieder auf `v=DMARC1; p=none;` setzen.

## Fehlersuche
Supabase → **Logs → Auth** → Eintrag öffnen → **Raw** → Feld `error`.
Brevo → **Transactional → Logs** zeigt jede E-Mail mit Status.
