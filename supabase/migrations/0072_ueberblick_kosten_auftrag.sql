-- =====================================================================
-- intern-wich-immobilien – KPI overview: "Werbekosten je Auftrag" counted like the Meta funnel, WICH-7.8 (Caleb 08.12.2026)
--
--  0071 divided the spend of Meta campaigns by the mandates of only those Akquise contacts that could be matched to a
--  campaign by e-mail (VibeTrack). Few contacts are matched, so the result (6.038 €) was far too high.
--  Now: all Meta spend this year ÷ mandates from Meta leads this year – the same Meta rule as "Nur Meta" in the funnel
--  (Suchauftrag = Meta; Erstgespräch/Anruf only with a match), so card and funnel agree.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0071.
-- =====================================================================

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
    'ziele', (select jsonb_object_agg(key, jsonb_build_object('wert', wert, 'geaendert_am', geaendert_am)) from public.kennzahlen_ziele),
    'monat', v_monat,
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
