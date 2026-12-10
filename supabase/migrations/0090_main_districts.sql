-- =====================================================================
-- intern-wich-immobilien – main districts, WICH-7.8 (Caleb 10.12.2026)
--
--  "We should have some major districts and then the rest falls under Weitere Landkreise:
--   Kronach, Kulmbach, Bayreuth, Sonneberg, Coburg, Lichtenfels, Bamberg, Hof."
--
--  - wich_main_districts()   the 8 main districts (Sonneberg is new; Forchheim and Wunsiedel are no longer own rows)
--  - wich_kreise()           the 8 + "Weitere Landkreise" + "Alle Landkreise (übergreifend)" (was "Oberfranken
--                            (übergreifend)" – Sonneberg is in Thuringia, so "Oberfranken" no longer fits)
--  - campaigns already assigned: Forchheim/Wunsiedel → Weitere Landkreise, Oberfranken (übergreifend) → Alle Landkreise
--  - suggestion from the campaign name: a main district → itself; another district name → Weitere Landkreise;
--    Oberfranken/Investor/MFH → Alle Landkreise (übergreifend)
--  - kennzahlen_landkreise: mandates/sales with a postcode outside the 8 count under "Weitere Landkreise"
--    (before: own rows per district); "Unbekannt" only when onOffice has no postcode.
--  - a campaign can now have up to 10 districts (was 6).
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0089.
-- =====================================================================

create or replace function public.wich_main_districts()
returns text[]
language sql immutable set search_path = ''
as $$ select array['Kronach', 'Kulmbach', 'Bayreuth', 'Sonneberg', 'Coburg', 'Lichtenfels', 'Bamberg', 'Hof'] $$;
grant execute on function public.wich_main_districts() to authenticated, service_role;

-- order = order on the page
create or replace function public.wich_kreise()
returns text[]
language sql immutable set search_path = ''
as $$ select public.wich_main_districts() || array['Weitere Landkreise', 'Alle Landkreise (übergreifend)'] $$;
grant execute on function public.wich_kreise() to authenticated, service_role;

alter table public.meta_kampagnen_kreis drop constraint if exists meta_kampagnen_kreis_kreise_check;
alter table public.meta_kampagnen_kreis add constraint meta_kampagnen_kreis_kreise_check
  check (cardinality(kreise) between 1 and 10);

-- existing assignments to the new names (without duplicates, order kept)
update public.meta_kampagnen_kreis k
   set kreise = (
     select array_agg(x order by first_pos)
       from (select x, min(pos) as first_pos
               from unnest(array(
                      select case when d in ('Forchheim', 'Wunsiedel') then 'Weitere Landkreise'
                                  when d = 'Oberfranken (übergreifend)' then 'Alle Landkreise (übergreifend)'
                                  else d end
                        from unnest(k.kreise) d)) with ordinality as t(x, pos)
              group by x) y)
 where k.kreise && array['Forchheim', 'Wunsiedel', 'Oberfranken (übergreifend)'];

create or replace function public.meta_kreis_vorschlag(p_name text)
returns text[]
language sql immutable set search_path = ''
as $$
  select case
    when p_name is null then null
    when coalesce(array_length(k.found, 1), 0) > 0 then k.found
    when p_name ~* '\m(forchheim|wunsiedel|ha(ss|ß)berge|erlangen|schweinfurt|tirschenreuth|hildburghausen|n(ue|ü)rnberg|saalfeld)\M'
      then array['Weitere Landkreise']
    when p_name ~* 'oberfranken|investor|mehrfamilien|\mmfh\M' then array['Alle Landkreise (übergreifend)']
    else null
  end
  from (select array(select x from unnest(public.wich_main_districts()) x
                      where p_name ~* ('\m' || x || '\M')) as found) k;
$$;
grant execute on function public.meta_kreis_vorschlag(text) to authenticated, service_role;

create or replace function public.kennzahlen_landkreise(p_von date, p_bis date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  with namen as (
    select distinct on (campaign_id) campaign_id, campaign_name
      from public.meta_ads where campaign_id is not null order by campaign_id, updated_at desc
  ), kamp as (   -- every campaign with its districts (confirmed, else suggested)
    select n.campaign_id, n.campaign_name,
           coalesce(k.kreise, public.meta_kreis_vorschlag(n.campaign_name)) as kreise,
           k.kreise is not null as bestaetigt
      from namen n left join public.meta_kampagnen_kreis k on k.campaign_id = n.campaign_id
  ), spend as (
    select d.campaign_id, sum(d.spend) as ausgaben
      from public.meta_ads_daily d where d.day between p_von and p_bis group by 1 having sum(d.spend) > 0
  ), leads as (
    select meta_campaign_id as campaign_id, count(*) as n
      from public.kennzahlen_vt_ziele
     where gruppe = 'verkaeufer' and meta_campaign_id is not null and tag between p_von and p_bis
     group by 1
  ), je_kamp as (
    select k.campaign_id, k.campaign_name, k.kreise, k.bestaetigt,
           coalesce(s.ausgaben, 0) as ausgaben, coalesce(l.n, 0) as leads
      from kamp k left join spend s using (campaign_id) left join leads l using (campaign_id)
     where coalesce(s.ausgaben, 0) > 0 or coalesce(l.n, 0) > 0
  ), meta_kreis as (   -- split equally over the campaign's districts
    select kr as landkreis, sum(ausgaben / cardinality(kreise)) as ausgaben, sum(leads::numeric / cardinality(kreise)) as leads
      from je_kamp, unnest(kreise) kr where kreise is not null group by kr
  ), oo as (   -- 0090: a main district stays itself, every other known postcode counts as "Weitere Landkreise"
    select case
             when p.landkreis = any(public.wich_main_districts()) then p.landkreis
             when nullif(btrim(coalesce(a.plz, '')), '') is not null then 'Weitere Landkreise'
             else 'Unbekannt'
           end as landkreis, a.*
      from public.onoffice_auftraege a left join public.plz_landkreis p on p.plz = left(a.plz, 5)
     where lower(coalesce(a.vermarktungsart, '')) = 'kauf'
  ), oo_kreis as (
    select landkreis,
           count(*) filter (where auftrag_am between p_von and p_bis) as auftraege,
           count(*) filter (where notar_am between p_von and least(p_bis, current_date)) as verkauft,
           coalesce(sum(provision_netto) filter (where notar_am between p_von and least(p_bis, current_date)), 0) as provision
      from oo group by landkreis
  ), alle as (
    select coalesce(m.landkreis, o.landkreis) as landkreis,
           round(coalesce(m.ausgaben, 0)) as ausgaben, round(coalesce(m.leads, 0), 1) as leads,
           coalesce(o.auftraege, 0) as auftraege, coalesce(o.verkauft, 0) as verkauft, round(coalesce(o.provision, 0)) as provision
      from meta_kreis m full join oo_kreis o on o.landkreis = m.landkreis
  )
  select jsonb_build_object(
    'von', p_von, 'bis', p_bis,
    -- Wich's districts in fixed order (also with zeros), then other districts with activity
    'kreise', (select coalesce(jsonb_agg(to_jsonb(x) order by x.ord, x.provision desc), '[]'::jsonb) from (
        select a.*, coalesce(array_position(public.wich_kreise(), a.landkreis), 100) as ord
          from alle a where a.landkreis <> 'Unbekannt'
           and (a.landkreis = any(public.wich_kreise()) or a.auftraege > 0 or a.verkauft > 0)
        union all
        select w, 0, 0, 0, 0, 0, array_position(public.wich_kreise(), w)
          from unnest(public.wich_kreise()) w where not exists (select 1 from alle a where a.landkreis = w)) x),
    'unbekannt', (select jsonb_build_object('auftraege', auftraege, 'verkauft', verkauft) from oo_kreis where landkreis = 'Unbekannt'),
    'ohne_kreis', (select jsonb_build_object('kampagnen', count(*), 'ausgaben', round(coalesce(sum(ausgaben), 0)))
                     from je_kamp where kreise is null),
    'kampagnen', (select coalesce(jsonb_agg(jsonb_build_object('campaign_id', campaign_id, 'name', coalesce(campaign_name, campaign_id),
                     'kreise', kreise, 'bestaetigt', bestaetigt, 'ausgaben', round(ausgaben), 'leads', leads) order by ausgaben desc), '[]'::jsonb)
                    from je_kamp),
    'plz_fehlt', (select count(*) from public.onoffice_auftraege where plz is null),
    'stand', (select max(synced_at) from public.onoffice_auftraege)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_landkreise(date, date) from public, anon;
grant execute on function public.kennzahlen_landkreise(date, date) to authenticated, service_role;

notify pgrst, 'reload schema';
