-- =====================================================================
-- intern-wich-immobilien – what became of our mandates (onOffice), WICH-7.5 (Caleb 07.12.2026)
--
--  The funnel ended with "Auftrag → Verkauft" and made every open mandate look lost. onOffice knows better:
--    * verkauft_am  = notary date (onOffice sets it after the appointment)  → sold
--    * auftragvon   = start of the mandate                                  → which mandates count, and the period
--    * status2      = Aktive Vermarktung, Reserviert/Abschlussphase, Absage, Archiviert …
--  Four groups (function onoffice_auftrag_gruppe, one place to change):
--    verkauft          notary date today or earlier, or status "Verkauft"
--    notartermin       notary date in the future, an upcoming notary appointment, or "Reserviert/Abschlussphase"
--    in_vermarktung    "Aktive Vermarktung", "Auftrag"
--    beendet           "Absage", "Archiviert" (without notary date), inactive
--    zuordnen          anything else with a mandate date – shown with its status so nothing disappears silently
--  Only Kauf (sale) estates with a mandate date ("Auftrag von") count; the period is by that date.
--  Per lead / per Meta campaign this needs the link Akquise ↔ onOffice (WICH-18).
--
--  Filled every night by deploy/onoffice_auftraege.py (Python, read only – nothing is written to onOffice).
--  No customer data: estate id, status, dates, prices, commission, responsible user id.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0066.
-- =====================================================================

create table if not exists public.onoffice_auftraege (
  estate_id        text primary key,     -- onOffice record id (same as onoffice_estates.id)
  vermarktungsart  text,                 -- label, e.g. "Kauf"
  status_key       text,                 -- status2 key, e.g. "status2obj_aktiv"
  status           text,                 -- status2 label, e.g. "Aktive Vermarktung"
  auftrag_am       date,                 -- "Auftrag von"
  notar_am         date,                 -- "Verkauft am / Notartermin" (verkauft_am)
  angebotspreis    numeric,              -- kaufpreis
  verkaufspreis    numeric,              -- actual sale price (ind_2814_Feld_ObjPreise310)
  provision_netto  numeric,              -- total commission net (ind_2880_Feld_ObjPreise314)
  user_id          text,                 -- responsible onOffice user
  synced_at        timestamptz not null default now()
);
create index if not exists onoffice_auftraege_auftrag on public.onoffice_auftraege (auftrag_am);

-- business figures: only through the function below (admins); the script writes with the secret key
alter table public.onoffice_auftraege enable row level security;
revoke all on table public.onoffice_auftraege from anon, authenticated;
grant all on table public.onoffice_auftraege to service_role;

-- the grouping rule in ONE place (labels and keys, because some statuses come without label, e.g. status2obj_inaktiv)
create or replace function public.onoffice_auftrag_gruppe(p_status text, p_key text, p_notar date, p_notar_termin boolean)
returns text
language sql stable set search_path = ''
as $$
  select case
    when p_notar is not null and p_notar <= current_date then 'verkauft'
    when lower(coalesce(p_status, '')) = 'verkauft' or p_key = 'verkauft' then 'verkauft'
    when p_notar is not null or coalesce(p_notar_termin, false)
      or lower(coalesce(p_status, '')) like 'reserviert%' or p_key = 'reserviert' then 'notartermin'
    when lower(coalesce(p_status, '')) in ('aktive vermarktung', 'auftrag') or p_key = 'status2obj_aktiv' then 'in_vermarktung'
    when lower(coalesce(p_status, '')) in ('absage', 'archiviert', 'status2obj_inaktiv', 'inaktiv')
      or p_key in ('status2obj_archiviert', 'status2obj_inaktiv') then 'beendet'
    else 'zuordnen'
  end;
$$;
revoke all on function public.onoffice_auftrag_gruppe(text, text, date, boolean) from public, anon, authenticated;
grant execute on function public.onoffice_auftrag_gruppe(text, text, date, boolean) to service_role;

-- what became of the mandates started in the period
create or replace function public.kennzahlen_auftraege(p_von date, p_bis date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  with basis as (
    select a.*,
           public.onoffice_auftrag_gruppe(a.status, a.status_key, a.notar_am,
             exists (select 1 from public.onoffice_appointments t
                      where t.estate_id = a.estate_id and t.start_at >= now()
                        and t.type_label ilike 'notar%' and coalesce(t.status, '') not ilike 'cancel%')) as gruppe
      from public.onoffice_auftraege a
     where lower(coalesce(a.vermarktungsart, '')) = 'kauf'
  ), im as (
    select * from basis where auftrag_am between p_von and p_bis
  )
  select jsonb_build_object(
    'gruppen', (select coalesce(jsonb_object_agg(g.gruppe, g.x), '{}'::jsonb) from (
        select gruppe, jsonb_build_object(
                 'anzahl', count(*),
                 'angebotspreis', coalesce(sum(angebotspreis), 0),
                 'verkaufspreis', coalesce(sum(coalesce(verkaufspreis, angebotspreis)), 0),
                 'provision', coalesce(sum(provision_netto), 0),
                 'mit_provision', count(provision_netto)) as x
          from im group by gruppe) g),
    -- statuses that do not fit a group yet (e.g. "Reakquise") – shown so nothing disappears silently
    'zuordnen', (select coalesce(jsonb_agg(z order by z.anzahl desc), '[]'::jsonb) from (
        select coalesce(status, status_key, '–') as status, count(*) as anzahl
          from im where gruppe = 'zuordnen' group by 1) z),
    -- median days from mandate to notary (sold in this cohort)
    'dauer_tage', (select percentile_cont(0.5) within group (order by notar_am - auftrag_am)
                     from im where gruppe = 'verkauft' and notar_am is not null and notar_am >= auftrag_am),
    -- sold / ended estates without "Auftrag von" – cannot be put in a period, so they are not counted
    'ohne_datum', (select count(*) from basis where auftrag_am is null and gruppe in ('verkauft', 'notartermin', 'in_vermarktung', 'beendet')),
    'stand', (select max(synced_at) from public.onoffice_auftraege)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_auftraege(date, date) from public, anon;
grant execute on function public.kennzahlen_auftraege(date, date) to authenticated, service_role;
