---
titel: Benutzer verwalten
bereich: 5 Admin
zugriff: admin
stand: 17.11.2026
autor: Caleb James
---

# Benutzer verwalten

Bis es eine Admin-Seite in der App gibt, laufen diese Handgriffe über den
**Supabase SQL Editor** (Projekt auswählen → SQL Editor → New query → Run).
Jede Änderung landet automatisch im Protokoll.

## Neue Person freischalten
```sql
insert into public.allowed_emails (email, full_name, roles)
values ('vorname.nachname@wich-immobilien.de', 'Vorname Nachname', '{sales}');
```
- E-Mail **kleingeschrieben**.
- Rollen: `admin`, `management`, `sales`, `office` – mehrere so: `'{sales,office}'`. `everyone` kommt automatisch dazu.
- Danach der Person sagen: unter `/registrieren` ein Konto anlegen, E-Mail bestätigen, Authenticator einrichten.

## Rolle hinzufügen / entfernen (bestehendes Konto)
```sql
-- hinzufügen
insert into public.user_roles (user_id, role)
select id, 'office' from public.profiles where email = 'vorname.nachname@wich-immobilien.de';

-- entfernen
delete from public.user_roles
where role = 'office'
  and user_id = (select id from public.profiles where email = 'vorname.nachname@wich-immobilien.de');
```

## Person scheidet aus
1. Aus der Freigabeliste entfernen (kann sich nicht neu registrieren):
   ```sql
   delete from public.allowed_emails where email = 'vorname.nachname@wich-immobilien.de';
   ```
2. Supabase → **Authentication → Users** → Person → **⋮ → Delete user**
   (Profil und Rollen werden mitgelöscht, das Protokoll bleibt erhalten).
3. Zugänge in allen anderen Diensten prüfen (siehe [Konten und Dienste](../04-betrieb/konten-und-dienste.md)).

## Überblick: wer hat welche Rollen?
```sql
select p.email, p.full_name, p.is_active, array_agg(ur.role order by ur.role) as rollen
from public.profiles p
left join public.user_roles ur on ur.user_id = p.id
group by p.email, p.full_name, p.is_active
order by p.email;
```

## Protokoll ansehen
```sql
select at, action, entity, entity_id
from public.audit_log
order by at desc
limit 50;
```
