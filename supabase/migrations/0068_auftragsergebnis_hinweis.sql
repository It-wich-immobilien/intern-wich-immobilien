-- =====================================================================
-- intern-wich-immobilien – "Was aus den Aufträgen wurde": fix of the note at the bottom, WICH-7.5 (Caleb 07.12.2026)
--
--  0067 said "299 sold or ended estates have no 'Auftrag von'". That counted every "Absage" (97) and every
--  archived valuation – estates that never were mandates (onOffice check 07.12.: Absage has 0 mandate dates).
--  Now the note counts only SOLD estates without a mandate date: real sales missing from the periods.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0067.
-- =====================================================================

-- what became of the mandates started in the period (0068: note counts only sold estates without mandate date)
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
    -- SOLD estates without "Auftrag von" – real sales that cannot be put in a period (not counted above).
    -- Not "Absage"/archived without date: those never were mandates (no mandate date), so they are no gap.
    'ohne_datum', (select count(*) from basis where auftrag_am is null and gruppe = 'verkauft'),
    'stand', (select max(synced_at) from public.onoffice_auftraege)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_auftraege(date, date) from public, anon;
grant execute on function public.kennzahlen_auftraege(date, date) to authenticated, service_role;
