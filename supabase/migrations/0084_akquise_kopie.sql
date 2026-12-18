-- =====================================================================
-- intern-wich-immobilien – WICH-18 Akquise move, part 1: copy of the tables WITHOUT customer data
--
--  Niclas (09.12.2026): the Akquise app has a read interface (one key, read only). Everything moves into Wich Intern;
--  the old app is switched off at the end. Caleb (09.12.2026): customer data (people, properties, calls, documents)
--  does not go into the test system – part 2 decides where it goes.
--
--  Part 1 copies only these tables (advertising, targets, CEO figures, reviews):
--    ad_tage, kampagne_quelle, werbung_woche, werbung_hand, marketing_weeks, kennzahl_verlauf, ziele,
--    bewertungen, google_bewertungen, markt_kauffaelle
--  The check constraint below is the guarantee: no other table can be stored here, whatever the script does.
--
--  Storage: one row per source row, as it comes from the interface (jsonb), with the source table and its key.
--  Typed tables and views follow when the views are built (part 3). The copy runs every 30 minutes
--  (deploy/akquise_kopie.py) and is a full refresh: rows that disappeared in the Akquise app disappear here too.
--  akquise_kopie_laeufe keeps the last run per table (rows, errors) for /admin/akquise.
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0083.
-- =====================================================================

create table if not exists public.akquise_kopie (
  tabelle    text not null check (tabelle in ('ad_tage', 'kampagne_quelle', 'werbung_woche', 'werbung_hand', 'marketing_weeks',
                                              'kennzahl_verlauf', 'ziele', 'bewertungen', 'google_bewertungen', 'markt_kauffaelle')),
  schluessel text not null,             -- the row's key in the Akquise app, e.g. "2026-12-08|meta|1203…"
  daten      jsonb not null,            -- the row as the interface returns it
  geholt_at  timestamptz not null default now(),
  primary key (tabelle, schluessel)
);
alter table public.akquise_kopie enable row level security;
revoke all on table public.akquise_kopie from anon, authenticated;
grant all on table public.akquise_kopie to service_role;

create table if not exists public.akquise_kopie_laeufe (
  tabelle      text primary key,
  zeilen       int not null default 0,  -- rows copied in the last run
  quelle       int,                     -- rows the Akquise app reported for the table
  gelaufen_at  timestamptz not null default now(),
  fehler       text
);
alter table public.akquise_kopie_laeufe enable row level security;
revoke all on table public.akquise_kopie_laeufe from anon, authenticated;
grant all on table public.akquise_kopie_laeufe to service_role;

-- status for /admin/akquise: last run per table + Niclas's targets from the Akquise app (table "ziele"). Admins only.
create or replace function public.akquise_kopie_stand()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object(
    'laeufe', (select coalesce(jsonb_agg(jsonb_build_object(
                 'tabelle', l.tabelle, 'zeilen', l.zeilen, 'quelle', l.quelle, 'gelaufen_at', l.gelaufen_at, 'fehler', l.fehler,
                 'gespeichert', (select count(*) from public.akquise_kopie k where k.tabelle = l.tabelle))
                 order by l.tabelle), '[]'::jsonb)
                 from public.akquise_kopie_laeufe l),
    'ziele', (select coalesce(jsonb_agg(k.daten order by k.daten ->> 'nutzer_id', k.daten ->> 'kennzahl'), '[]'::jsonb)
                from public.akquise_kopie k where k.tabelle = 'ziele'));
end;
$$;
revoke all on function public.akquise_kopie_stand() from public, anon;
grant execute on function public.akquise_kopie_stand() to authenticated, service_role;

notify pgrst, 'reload schema';
