-- =====================================================================
-- intern-wich-immobilien – WICH-3.4 onOffice lesend (Kopie alle 15 Minuten)
--
--  * Kopie der nötigen Felder aus onOffice – nur lesen, nie zurückschreiben:
--      onoffice_users         Mitarbeitende in onOffice (für die Zuordnung im Profil)
--      onoffice_estates       Objekte: Nr., Titel, Art, Vermarktungsart, Status, Adresse, Preis, Betreuer
--      onoffice_appointments  Termine (gestern bis +30 Tage): Zeit, Art, Status, Betreff, Teilnehmende, Objekt
--    Private Termine: kein Betreff (wird gar nicht gespeichert).
--  * Sichtbar für alle angemeldeten Mitarbeitenden (Entscheidung: alle sehen Kundendaten wie in onOffice).
--  * Schreiben nur der Abgleich auf dem Server (Secret Key), nie der Browser.
--  * onoffice_sync: Zeitpunkt, Ergebnis und Anzahl des letzten Abgleichs (für Admin → Systemstatus)
--    und eine Sperre, damit nie zwei Abgleiche gleichzeitig laufen.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0024.
-- =====================================================================

create table if not exists public.onoffice_users (
  id         text primary key,          -- onOffice-Benutzer-ID (z. B. "97")
  username   text,
  name       text,
  active     boolean not null default true,
  synced_at  timestamptz not null default now()
);

create table if not exists public.onoffice_estates (
  id              text primary key,     -- onOffice-Datensatznr.
  objektnr        text,                 -- Objekt-ID (extern)
  title           text,
  objektart       text,
  vermarktungsart text,
  status          text,                 -- Status (status2), z. B. „Aktive Vermarktung“
  street          text,
  house_no        text,
  zip             text,
  city            text,
  price           numeric,              -- Kaufpreis
  rent            numeric,              -- Kaltmiete
  user_id         text,                 -- Betreuer (onOffice-Benutzer-ID)
  created_on      date,
  synced_at       timestamptz not null default now()
);
create index if not exists onoffice_estates_user_idx on public.onoffice_estates (user_id, status);
create index if not exists onoffice_estates_status_idx on public.onoffice_estates (status);

create table if not exists public.onoffice_appointments (
  id          text primary key,         -- onOffice-Termin-ID
  start_at    timestamptz not null,
  end_at      timestamptz,
  all_day     boolean not null default false,
  type_label  text,                     -- Terminart, z. B. „Notartermin“, „Besichtigung“
  status      text,                     -- active / completed / canceled …
  subject     text,                     -- leer bei privaten Terminen
  location    text,
  private     boolean not null default false,
  user_ids    text[] not null default '{}', -- Teilnehmende (onOffice-Benutzer-IDs)
  estate_id   text,                     -- verknüpftes Objekt (erstes)
  synced_at   timestamptz not null default now()
);
create index if not exists onoffice_appointments_start_idx on public.onoffice_appointments (start_at);
create index if not exists onoffice_appointments_users_idx on public.onoffice_appointments using gin (user_ids);

create table if not exists public.onoffice_sync (
  id            int primary key default 1 check (id = 1),
  running_since timestamptz,
  last_run_at   timestamptz,
  last_ok_at    timestamptz,
  last_error    text,
  estates       int,
  appointments  int,
  users         int
);
insert into public.onoffice_sync (id) values (1) on conflict (id) do nothing;

-- Lesen: alle angemeldeten Mitarbeitenden (mit Authenticator-Code). Schreiben: nur der Abgleich (Secret Key).
do $$
declare tbl text;
begin
  foreach tbl in array array['onoffice_users', 'onoffice_estates', 'onoffice_appointments', 'onoffice_sync'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %1$s_read on public.%1$s', tbl);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated
                      using ((auth.jwt() ->> ''aal'') = ''aal2'')', tbl);
  end loop;
end;
$$;

-- Sperre für den Abgleich (nur Server/Secret Key): true = darf jetzt abgleichen
create or replace function public.onoffice_sync_start()
returns boolean
language sql security definer set search_path = ''
as $$
  update public.onoffice_sync set running_since = now(), last_run_at = now()
   where id = 1 and (running_since is null or running_since < now() - interval '10 minutes')
  returning true;
$$;
revoke execute on function public.onoffice_sync_start() from public, anon, authenticated;
grant execute on function public.onoffice_sync_start() to service_role;
