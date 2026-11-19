---
titel: "Benutzer verwalten"
pfad: "/wiki/admin/benutzer-verwalten"
sichtbar_fuer: "admin"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-18"
version: 4
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Benutzer verwalten
> **Ab 18.11.2026 im [Admin-Dashboard](./admin-dashboard.md):** Einladen, Rollen, Deaktivieren und Authenticator zurücksetzen gehen dort per Klick – mit Namen in den Aktivitäten. Die SQL-Befehle unten sind nur noch der **Notfall-Weg** (z. B. wenn kein Admin mehr Zugang hat).

Notfall-Weg über den **Supabase SQL Editor** (Projekt auswählen → SQL Editor → New query → Run).
Jede Änderung landet automatisch im Protokoll.

## Neue Person freischalten
```sql
insert into public.allowed_emails (email, full_name, roles)
values ('vorname.nachname@wich-immobilien.de', 'Vorname Nachname', '{sales}');
```
- E-Mail **kleingeschrieben**.
- Rollen: `admin`, `management` (Geschäftsführung), `bizdev` (Business Development), `marketing`, `akquise`, `sales` (Verkauf), `finance` (Finanzen), `hr` (Personal), `office` (Organisation) – mehrere so: `'{sales,office}'`. `everyone` kommt automatisch dazu.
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
3. Zugänge in allen anderen Diensten prüfen (siehe [Konten und Dienste](../betrieb/konten-und-dienste.md)).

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

