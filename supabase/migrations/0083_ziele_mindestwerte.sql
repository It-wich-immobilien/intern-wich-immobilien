-- =====================================================================
-- intern-wich-immobilien – Niclas's answers of 09.12.2026 (WICH-7.8): fixed minimums, target = average
--
--  1. The six values are fixed MINIMUMS: 10 mandates · 43 % · 50 % · 21 % · at most 375 € · ROAS 6.
--     The TARGET is the average of the last three completed months, never worse than the minimum.
--     Fewer than three months with data → the minimum is the target.
--  2. Traffic light: green from the target, yellow between minimum and target, red below the minimum.
--     Card 5 (ad spend per qualified inquiry): green up to the target, yellow up to 500 €, red from 501 €.
--  3. Qualified inquiry = house + postcode in our eight districts or an approved test area + owner reachable +
--     not "fake / no interest" in the CRM. Needs the Akquise data (WICH-18); until then card 5 counts all seller
--     leads from Meta and says "preliminary". ROAS stays grey.
--
--  Changes: kennzahlen_ziele.wert = minimum = Niclas's values (the suggestions engine compares against wert, so it
--  now flags what is below the minimum); kennzahlen_ueberblick() also returns "monate" (last three completed months).
--  The target itself is calculated in the app (lib/marketing/ziele.ts) from "monate".
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0082.
-- =====================================================================

update public.kennzahlen_ziele set wert = 10,  minimum = 10,  gelb_bis = null, geaendert_am = now() where key = 'auftraege_monat';
update public.kennzahlen_ziele set wert = 43,  minimum = 43,  gelb_bis = null, geaendert_am = now() where key = 'lead_termin';
update public.kennzahlen_ziele set wert = 50,  minimum = 50,  gelb_bis = null, geaendert_am = now() where key = 'termin_auftrag';
update public.kennzahlen_ziele set wert = 21,  minimum = 21,  gelb_bis = null, geaendert_am = now() where key = 'lead_auftrag';
update public.kennzahlen_ziele set wert = 375, minimum = 375, gelb_bis = 500,  geaendert_am = now() where key = 'kosten_lead';
update public.kennzahlen_ziele set wert = 6,   minimum = 6,   gelb_bis = null, geaendert_am = now() where key = 'roas';

create or replace function public.kennzahlen_ueberblick()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_jahr     date := date_trunc('year', current_date)::date;
  v_monat    date := (date_trunc('month', current_date) - interval '1 month')::date;  -- last full month
  v_trichter jsonb;
  v_meta     jsonb;
  v_res      jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  v_trichter := public.kennzahlen_trichter(v_jahr, current_date, false) -> 'schritte';
  v_meta     := public.kennzahlen_trichter(v_jahr, current_date, true) -> 'schritte';   -- "Nur Meta" (0065 rule)

  select jsonb_build_object(
    'ziele', (select jsonb_object_agg(key, jsonb_build_object('wert', wert, 'minimum', minimum, 'gelb_bis', gelb_bis, 'geaendert_am', geaendert_am))
               from public.kennzahlen_ziele),
    'monat', v_monat,
    -- the last three completed months (oldest first): actual value per card = the last one, target = their average
    -- (Niclas 09.12.2026). Rates are per lead cohort: leads created in that month and what became of them.
    'monate', (select jsonb_agg(jsonb_build_object(
                 'monat', m.monat,
                 'auftraege_monat', (select count(*) from public.onoffice_auftraege
                                      where lower(coalesce(vermarktungsart, '')) = 'kauf'
                                        and auftrag_am >= m.monat and auftrag_am < (m.monat + interval '1 month')::date),
                 'leads', coalesce((m.tr ->> 'leads')::int, 0),
                 'termine', coalesce((m.tr ->> 'termin')::int, 0),
                 'auftraege', coalesce((m.tr ->> 'auftrag')::int, 0),
                 'meta_ausgaben', (select coalesce(sum(km.ausgaben), 0) from public.kennzahlen_monat km where km.monat = m.monat),
                 'meta_verkaeufer_leads', (select coalesce(sum(km.verkaeufer_leads_meta), 0) from public.kennzahlen_monat km where km.monat = m.monat))
                 order by m.monat)
                 from (select g.monat::date as monat,
                              public.kennzahlen_trichter(g.monat::date, ((g.monat + interval '1 month')::date - 1), false) -> 'schritte' as tr
                         from generate_series(v_monat - interval '2 months', v_monat, interval '1 month') as g(monat)) m),
    'jahr', v_jahr,
    'ist', jsonb_build_object(
      'auftraege_monat', (select count(*) from public.onoffice_auftraege
                            where lower(coalesce(vermarktungsart, '')) = 'kauf'
                              and auftrag_am >= v_monat and auftrag_am < (v_monat + interval '1 month')::date),
      'auftraege_laufend', (select count(*) from public.onoffice_auftraege
                              where lower(coalesce(vermarktungsart, '')) = 'kauf' and auftrag_am >= date_trunc('month', current_date)::date),
      'leads', coalesce((v_trichter ->> 'leads')::int, 0),
      'termine', coalesce((v_trichter ->> 'termin')::int, 0),
      'auftraege', coalesce((v_trichter ->> 'auftrag')::int, 0),
      'meta_ausgaben_jahr', (select coalesce(sum(ausgaben), 0) from public.kennzahlen_monat where monat >= v_jahr),
      'meta_verkaeufer_leads_jahr', (select coalesce(sum(verkaeufer_leads_meta), 0) from public.kennzahlen_monat where monat >= v_jahr),
      -- per mandate: ALL Meta spend this year ÷ mandates from Meta leads this year (same rule as "Nur Meta" in the funnel).
      -- 0071 used only contacts matched by e-mail (few) against the full spend of their campaigns → far too high.
      'meta_auftraege_jahr', coalesce((v_meta ->> 'auftrag')::int, 0),
      'meta_leads_akquise_jahr', coalesce((v_meta ->> 'leads')::int, 0)),
    -- seller leads per week (VibeTrack = website, all sources), last 26 full or running weeks, gaps filled with 0
    'wochen', (select coalesce(jsonb_agg(jsonb_build_object('woche', w.woche, 'leads', coalesce(l.n, 0)) order by w.woche), '[]'::jsonb)
                 from generate_series(date_trunc('week', current_date) - interval '25 weeks', date_trunc('week', current_date), interval '1 week') as w(woche)
                 left join (select date_trunc('week', tag) as woche, count(*) as n
                              from public.kennzahlen_vt_ziele where gruppe = 'verkaeufer' and tag >= current_date - 190
                             group by 1) l on l.woche = w.woche),
    'stand', jsonb_build_object(
      'akquise', (select max(stand) from public.acq_importe),
      'onoffice', (select max(synced_at) from public.onoffice_auftraege),
      'vibetrack', (select max(ts) from public.vibetrack_conversions),
      'meta', (select max(day) from public.meta_ads_daily))
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_ueberblick() from public, anon;
grant execute on function public.kennzahlen_ueberblick() to authenticated, service_role;

notify pgrst, 'reload schema';
