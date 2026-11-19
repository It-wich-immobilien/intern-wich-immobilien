---
titel: "E-Mail-Versand (Supabase + Brevo)"
pfad: "/wiki/betrieb/e-mail-versand"
sichtbar_fuer: "admin"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 2
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# E-Mail-Versand (Supabase + Brevo)
```mermaid
flowchart LR
  A[Wich Immobilien Intern] -->|"Bitte E-Mail senden"| S[Supabase Auth]
  S -->|SMTP, Port 587| B[Brevo]
  B -->|"signiert mit DKIM<br/>für wich-immobilien.de"| M[Postfach der Person]
  D[DNS ALL-INKL] -. "DKIM: Brevo darf senden" .-> M
```

## 1. Supabase → URL-Einstellungen
**Authentication → URL Configuration**

| Feld | Wert (Entwicklung) |
|---|---|
| Site URL | `http://localhost:3000` |
| Redirect URLs | `http://localhost:3000/**` |

Beim Livegang: echte Adresse eintragen und `SITE_URL` in der `.env` anpassen.

## 2. Supabase → SMTP
**Authentication → Emails → SMTP Settings** (gilt pro Projekt)

| Feld | Wert |
|---|---|
| Enable custom SMTP | an |
| Sender email | `it@wich-immobilien.de` |
| Sender name | `Wich Intern` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | SMTP-Login aus Brevo (Settings → SMTP & API) |
| Password | SMTP-Schlüssel aus Brevo (`xsmtpsib-…`, im Passwort-Manager) |

Rate Limits: **Authentication → Rate Limits** → E-Mails: 30 pro Stunde.

## 3. Brevo
- **Absender** `it@wich-immobilien.de` bestätigt.
- **Settings → Security → Authorized IPs:** SMTP keys = **deaktiviert** (Supabase sendet von wechselnden IPs),
  API keys = **aktiviert**.
- **Domain `wich-immobilien.de` authentifiziert** am 17.11.2026.
- Kontrolle: **Transactional → Logs** zeigt jede E-Mail mit Status.

## 4. DNS bei ALL-INKL
KAS → Tools → DNS-Einstellungen → `wich-immobilien.de`

| Name | Typ | Wert | Zweck |
|---|---|---|---|
| *(leer = @)* | TXT | `brevo-code:…` | Nachweis, dass die Domain uns gehört |
| `brevo1._domainkey` | CNAME | `b1.wich-immobilien-de.dkim.brevo.com.` | DKIM-Signatur |
| `brevo2._domainkey` | CNAME | `b2.wich-immobilien-de.dkim.brevo.com.` | DKIM-Signatur |
| `_dmarc` | TXT | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` | **Geändert** am 17.11.2026, vorher `v=DMARC1; p=none;` |

**Rückgängig machen:** Die drei Brevo-Einträge löschen und `_dmarc` wieder auf `v=DMARC1; p=none;` setzen.
`p=none` bedeutet: Es wird nichts blockiert; `rua` schickt nur Statistiken (keine Inhalte) an Brevo.

## 5. E-Mail-Vorlagen (Deutsch)
**Authentication → Emails → Templates**

### „Confirm signup“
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

### „Reset password“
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

## 6. Fehlersuche
1. **Supabase → Logs → Auth** → Eintrag zur Uhrzeit öffnen → **Raw** → Feld `error`
2. **Brevo → Transactional → Logs** → Status der E-Mail (Sent / Delivered / Error)
3. Bekannte Fehler: siehe [Fehlerbehebung](../entwicklung/fehlerbehebung.md)

