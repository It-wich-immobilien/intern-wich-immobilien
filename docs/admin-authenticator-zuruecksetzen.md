# Admin: Authenticator einer Person zurücksetzen

**Wann?** Eine Person hat ihr Handy verloren, ein neues Handy oder die Authenticator-App gelöscht
und kann sich deshalb nicht mehr anmelden.

**Wer?** Nur Admins (Caleb, Niclas). Vorher kurz prüfen, dass die Anfrage wirklich von der
Person selbst kommt (z. B. persönlich oder per Anruf) – sonst könnte jemand fremdes ein Konto übernehmen.

## Schritte
1. Supabase → Projekt auswählen → **SQL Editor** → **New query**
2. Folgendes einfügen, die E-Mail-Adresse ersetzen, **Run**:

```sql
-- 1) Protokolleintrag: wer wurde zurückgesetzt
insert into public.audit_log (action, entity, entity_id, details)
select 'mfa_reset_by_admin', 'user', u.id::text, jsonb_build_object('email', u.email)
from auth.users u
where u.email = 'person@wich-immobilien.de';

-- 2) Authenticator entfernen
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'person@wich-immobilien.de');
```

3. Der Person sagen: Bei der nächsten Anmeldung (E-Mail + Passwort) erscheint automatisch
   die Seite **„Authenticator-App einrichten“** mit einem neuen QR-Code.

## Prüfen
```sql
select u.email, f.factor_type, f.status, f.created_at
from auth.mfa_factors f join auth.users u on u.id = f.user_id
order by f.created_at desc;
```
Die Person darf nach dem Zurücksetzen hier nicht mehr auftauchen (bis sie neu eingerichtet hat).

> Später wird dafür ein Button in der Admin-Seite gebaut.
