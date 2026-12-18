-- =====================================================================
-- intern-wich-immobilien – "Are we on track?" for the running month and year (Niclas 09.12.2026, WICH-21)
--
--  Instead of judging a month only after it is over, the KPIs show during the month: count so far, what we would need
--  by now for the target, a forecast to the end of the month/year, and where we stood on the same day in earlier
--  months and last year. The arithmetic (working days, forecast, comparisons) is in the app (lib/marketing/kurs.ts);
--  this function only delivers the daily numbers since 1 January of last year, up to yesterday (the nightly jobs
--  deliver complete days; today is not over yet):
--    auftraege    mandates from onOffice ("Auftrag von", purchase) per day
--    leads        seller leads from the website (VibeTrack goal events, all sources) per day
--    leads_meta   of those, the ones that came from Meta ads (for ad spend per inquiry)
--    ausgaben     Meta ad spend per day
--  plus the first day each source has data (comparisons before that show "no data", not 0).
--  Appointments and the rates built on them follow with the Akquise data (WICH-18 part 2). Admins only.
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0085.
-- =====================================================================

create or replace function public.kennzahlen_kurs()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_heute  date := (now() at time zone 'Europe/Berlin')::date;
  v_von    date := (date_trunc('year', (now() at time zone 'Europe/Berlin')) - interval '1 year')::date;
  v_bis    date := (now() at time zone 'Europe/Berlin')::date - 1;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  return jsonb_build_object(
    'heute', v_heute,
    'bis', v_bis,
    'tage', (select coalesce(jsonb_agg(jsonb_build_object('tag', x.tag, 'auftraege', x.auftraege, 'leads', x.leads,
                                                           'leads_meta', x.leads_meta, 'ausgaben', x.ausgaben) order by x.tag), '[]'::jsonb)
               from (select t.tag,
                            coalesce(sum(t.auftraege), 0) as auftraege, coalesce(sum(t.leads), 0) as leads,
                            coalesce(sum(t.leads_meta), 0) as leads_meta, coalesce(sum(t.ausgaben), 0) as ausgaben
                       from (select o.auftrag_am as tag, 1 as auftraege, 0 as leads, 0 as leads_meta, 0::numeric as ausgaben
                               from public.onoffice_auftraege o
                              where lower(coalesce(o.vermarktungsart, '')) = 'kauf' and o.auftrag_am between v_von and v_bis
                             union all
                             select z.tag, 0, 1, case when z.meta_campaign_id is not null then 1 else 0 end, 0
                               from public.kennzahlen_vt_ziele z
                              where z.gruppe = 'verkaeufer' and z.tag between v_von and v_bis
                             union all
                             select d.day, 0, 0, 0, sum(d.spend)
                               from public.meta_ads_daily d
                              where d.day between v_von and v_bis
                              group by d.day) t
                      group by t.tag) x),
    'erste', jsonb_build_object(
      'auftraege', (select min(auftrag_am) from public.onoffice_auftraege where lower(coalesce(vermarktungsart, '')) = 'kauf'),
      'leads', (select min(tag) from public.kennzahlen_vt_ziele where gruppe = 'verkaeufer'),
      'ausgaben', (select min(day) from public.meta_ads_daily)));
end;
$$;
revoke all on function public.kennzahlen_kurs() from public, anon;
grant execute on function public.kennzahlen_kurs() to authenticated, service_role;

notify pgrst, 'reload schema';
