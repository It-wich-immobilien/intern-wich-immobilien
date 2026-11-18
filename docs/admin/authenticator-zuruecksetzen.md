---
titel: "Authenticator einer Person zurücksetzen"
pfad: "/wiki/admin/authenticator-zuruecksetzen"
sichtbar_fuer: "admin"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-18"
version: 2
exportiert_am: "2026-11-18"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Authenticator einer Person zurücksetzen
**Wann?** Handy verloren, neues Handy oder Authenticator-App gelöscht.

**Wer?** Nur Admins. Vorher sicherstellen, dass die Anfrage **wirklich von der Person selbst** kommt
(persönlich oder per Anruf) – sonst könnte jemand Fremdes ein Konto übernehmen.

## Schritte
**Normalfall:** [Admin-Dashboard](./admin-dashboard.md) → *Personen* → Name → **Authenticator zurücksetzen** → Bestätigung anhaken → **Zurücksetzen**. Die Person wird abgemeldet und richtet beim nächsten Anmelden einen neuen Authenticator ein. Steht mit deinem Namen in den Aktivitäten.

**Notfall-Weg** (kein anderer Admin verfügbar): Supabase → **SQL Editor** → **New query** → E-Mail-Adresse ersetzen → **Run**:
```sql
-- 1) Protokolleintrag
insert into public.audit_log (action, entity, entity_id, details)
select 'mfa_reset_by_admin', 'user', u.id::text, jsonb_build_object('email', u.email)
from auth.users u
where u.email = 'person@wich-immobilien.de';

-- 2) Authenticator entfernen
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'person@wich-immobilien.de');
```
Danach: Bei der nächsten Anmeldung erscheint automatisch **„Authenticator-App einrichten“** mit neuem QR-Code.

## Prüfen
```sql
select u.email, f.factor_type, f.status, f.created_at
from auth.mfa_factors f join auth.users u on u.id = f.user_id
order by f.created_at desc;
```

> Später wird dafür ein Button in der Admin-Seite gebaut.

