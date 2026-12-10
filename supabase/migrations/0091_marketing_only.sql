-- =====================================================================
-- intern-wich-immobilien – only marketing in the marketing figures, WICH-7.8 (Caleb 10.12.2026)
--
--  "Not all campaigns were made for seller leads or to sell a house. We have campaigns about careers and
--   showing what the team looks like – it's not really about marketing." / "Anton is only for marketing.
--   Ads becomes only marketing; we still keep a small space where we see all ads."
--
--  - Category "personal" is now "Personal & Arbeitgeber" (recruiting + employer brand, e.g. team videos).
--    The suggestion from the campaign name also catches Bürokraft, Büromanager, Videograf, Fotograf, Team, Ausbildung …
--  - meta_ads_daily_marketing   = meta_ads_daily without campaigns of that category (confirmed or suggested).
--    Every marketing figure uses it: per month, per campaign, per ad (gallery + Anton), funnel, on track,
--    districts, suggestions. Return per campaign follows through kennzahlen_kampagnen.
--  - Still with ALL campaigns: kennzahlen_kategorien (shows the non-marketing spend as its own card),
--    meta_ads_search (Marketing › Ads: marketing by default, all on request), morning check, new-campaign notice.
--  - meta_ads_search: new default category "marketing"; answer has "non_marketing" (count for the small link).
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0090.
-- =====================================================================

-- 1. suggestion from the campaign name – recruiting and employer brand before everything else
create or replace function public.meta_kategorie_vorschlag(p_name text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_name ~* 'personal|recruit|bewerb|karriere|stelle|\mjobs?\M|mitarbeiter|ausbildung|azubi|b(ü|ue)ro(kraft|manager)|videograf|fotograf|\mteam\M|arbeitgeber' then 'personal'
    when p_name ~* 'retarget|remarket' then 'retargeting'
    when p_name ~* 'suchauftrag|investor|mehrfamilien|\mmfh\M' then 'suchauftrag'
    when p_name ~* 'erstgespr|bewertung|wertermittlung|\mleads?\M' then 'erstgespraech'
    when p_name ~* 'vertrauen|bekanntheit|marke|reichweite|awareness|branding' then 'vertrauen'
    when p_name ~* 'haus|objekt|immobilie|expos|verkauf|traffic' then 'haus'
    else null
  end;
$$;
revoke all on function public.meta_kategorie_vorschlag(text) from public, anon;
grant execute on function public.meta_kategorie_vorschlag(text) to authenticated, service_role;

-- 2. the campaigns that are not marketing, and the Meta days without them
create or replace function public.meta_non_marketing_campaigns()
returns setof text
language sql stable security definer set search_path = ''
as $$ select k.campaign_id from public.meta_kategorien_alle() k where k.kategorie = 'personal' and k.campaign_id is not null $$;
revoke all on function public.meta_non_marketing_campaigns() from public, anon, authenticated;
grant execute on function public.meta_non_marketing_campaigns() to service_role;

create or replace view public.meta_ads_daily_marketing with (security_invoker = false) as
select d.*
  from public.meta_ads_daily d
 where d.campaign_id is null
    or not exists (select 1 from public.meta_non_marketing_campaigns() n where n = d.campaign_id);
revoke all on public.meta_ads_daily_marketing from anon, authenticated;
grant select on public.meta_ads_daily_marketing to service_role;

-- 3. the marketing figures read the marketing days
-- kennzahlen_monat (from 0058_kennzahlen_ansichten.sql, only the Meta source changed)
create or replace view public.kennzahlen_monat with (security_invoker = false) as
with ausgaben as (
  select date_trunc('month', day)::date as monat, sum(spend) as ausgaben, sum(impressions) as impressionen,
         sum(link_clicks) as link_klicks, sum(leads) as meta_leads
    from public.meta_ads_daily_marketing group by 1
), leads as (
  select date_trunc('month', tag)::date as monat,
         count(*) filter (where gruppe = 'verkaeufer') as verkaeufer_leads,
         count(*) filter (where gruppe = 'verkaeufer' and meta_campaign_id is not null) as verkaeufer_leads_meta,
         count(*) filter (where gruppe = 'kaeufer') as kaeufer_leads,
         count(*) filter (where gruppe = 'recruiting') as bewerbungen
    from public.kennzahlen_vt_ziele group by 1
)
select coalesce(a.monat, l.monat) as monat,
       coalesce(a.ausgaben, 0) as ausgaben, coalesce(a.impressionen, 0) as impressionen,
       coalesce(a.link_klicks, 0) as link_klicks, coalesce(a.meta_leads, 0) as meta_leads,
       coalesce(l.verkaeufer_leads, 0) as verkaeufer_leads, coalesce(l.verkaeufer_leads_meta, 0) as verkaeufer_leads_meta,
       coalesce(l.kaeufer_leads, 0) as kaeufer_leads, coalesce(l.bewerbungen, 0) as bewerbungen,
       round(a.ausgaben / nullif(a.meta_leads, 0), 2) as kosten_je_meta_lead,
       round(a.ausgaben / nullif(l.verkaeufer_leads_meta, 0), 2) as kosten_je_verkaeufer_lead_meta
  from ausgaben a full join leads l on l.monat = a.monat;

-- kennzahlen_kampagnen (from 0058_kennzahlen_ansichten.sql, only the Meta source changed)
create or replace view public.kennzahlen_kampagnen with (security_invoker = false) as
with ausgaben as (
  select d.campaign_id, sum(d.spend) as ausgaben, sum(d.impressions) as impressionen, sum(d.link_clicks) as link_klicks,
         sum(d.leads) as meta_leads, min(d.day) as erster_tag, max(d.day) as letzter_tag
    from public.meta_ads_daily_marketing d group by 1
), leads as (
  select meta_campaign_id as campaign_id,
         count(*) filter (where gruppe = 'verkaeufer') as verkaeufer_leads,
         count(*) filter (where gruppe = 'kaeufer') as kaeufer_leads,
         count(*) filter (where gruppe = 'recruiting') as bewerbungen
    from public.kennzahlen_vt_ziele where meta_campaign_id is not null group by 1
), namen as (
  select distinct on (campaign_id) campaign_id, campaign_name from public.meta_ads order by campaign_id, updated_at desc
)
select a.campaign_id, n.campaign_name, a.erster_tag, a.letzter_tag,
       a.ausgaben, a.impressionen, a.link_klicks, a.meta_leads,
       coalesce(l.verkaeufer_leads, 0) as verkaeufer_leads, coalesce(l.kaeufer_leads, 0) as kaeufer_leads,
       coalesce(l.bewerbungen, 0) as bewerbungen,
       round(a.ausgaben / nullif(l.verkaeufer_leads, 0), 2) as kosten_je_verkaeufer_lead,
       round(a.ausgaben / nullif(l.kaeufer_leads, 0), 2) as kosten_je_kaeufer_lead,
       round(a.ausgaben / nullif(l.bewerbungen, 0), 2) as kosten_je_bewerbung
  from ausgaben a
  left join leads l on l.campaign_id = a.campaign_id
  left join namen n on n.campaign_id = a.campaign_id;

-- kennzahlen_anzeigen (from 0088_anzeigen_karussell.sql, only the Meta source changed)
create or replace view public.kennzahlen_anzeigen with (security_invoker = false) as
with ausgaben as (
  select d.ad_id, sum(d.spend) as ausgaben, sum(d.impressions) as impressionen, sum(d.link_clicks) as link_klicks,
         sum(d.leads) as meta_leads, min(d.day) as erster_tag, max(d.day) as letzter_tag
    from public.meta_ads_daily_marketing d group by 1
), leads as (
  select meta_ad_id as ad_id,
         count(*) filter (where gruppe = 'verkaeufer') as verkaeufer_leads,
         count(*) filter (where gruppe = 'kaeufer') as kaeufer_leads,
         count(*) filter (where gruppe = 'recruiting') as bewerbungen
    from public.kennzahlen_vt_ziele where meta_ad_id is not null group by 1
)
select a.ad_id, m.ad_name, m.campaign_id, m.campaign_name, m.status, m.title, m.body, m.link_url,
       a.erster_tag, a.letzter_tag, a.ausgaben, a.impressionen, a.link_klicks, a.meta_leads,
       round(100.0 * a.link_klicks / nullif(a.impressionen, 0), 2) as klickrate_prozent,
       coalesce(l.verkaeufer_leads, 0) as verkaeufer_leads, coalesce(l.kaeufer_leads, 0) as kaeufer_leads,
       coalesce(l.bewerbungen, 0) as bewerbungen,
       round(a.ausgaben / nullif(l.verkaeufer_leads, 0), 2) as kosten_je_verkaeufer_lead,
       round(a.ausgaben / nullif(l.kaeufer_leads, 0), 2) as kosten_je_kaeufer_lead,
       -- 0063: what the ad looks like (columns may only be added at the end of a view)
       m.format, m.bilder_anzahl, m.cta, m.bild_pfad,
       -- 0087: 2 × 2 still frames of a video ad and its length
       m.video_bild_pfad, m.video_laenge,
       -- 0088: all carousel cards as one picture, and each card (picture, headline, text)
       m.karten_bild_pfad, m.karten
  from ausgaben a
  left join leads l on l.ad_id = a.ad_id
  left join public.meta_ads m on m.ad_id = a.ad_id;

-- kennzahlen_trichter (from 0065_trichter_meta.sql, only the Meta source changed)
create or replace function public.kennzahlen_trichter(p_von date, p_bis date, p_nur_meta boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  with verk as (
    select o.kontakt_id, count(*) as verkauft, sum(s.provision_netto) as provision
      from public.acq_verkaeufe s join public.acq_objekte o on o.id = s.objekt_id
     group by o.kontakt_id
  ), basis as (
    select c.id, coalesce(c.quelle, '–') as quelle, c.rejection_type, c.angelegt_am,
           public.acq_meta_art(c.id) as meta_art,
           coalesce(v.verkauft, 0) as verkauft, coalesce(v.provision, 0) as provision,
           exists (select 1 from public.acq_termine t where t.kontakt_id = c.id) as hat_termin,
           exists (select 1 from public.acq_termine t where t.kontakt_id = c.id and t.status = 'angenommen') as hat_angenommen,
           c.pipeline_stage = 'auftrag' as hat_auftrag
      from public.acq_kontakte c
      left join verk v on v.kontakt_id = c.id
  ), k as (   -- cumulative: a later step implies the earlier ones
    select b.*,
           (b.verkauft > 0) as s_verkauft,
           (b.hat_auftrag or b.verkauft > 0) as s_auftrag,
           (b.hat_angenommen or b.hat_auftrag or b.verkauft > 0) as s_angenommen,
           (b.hat_termin or b.hat_angenommen or b.hat_auftrag or b.verkauft > 0) as s_termin
      from basis b
  ), sel as (
    select * from k
     where (k.angelegt_am at time zone 'Europe/Berlin')::date between p_von and p_bis
       and (not p_nur_meta or k.meta_art is not null)
  )
  select jsonb_build_object(
    'von', p_von, 'bis', p_bis, 'nur_meta', p_nur_meta,
    'schritte', (select jsonb_build_object(
        'leads', count(*),
        'termin', count(*) filter (where s_termin),
        'angenommen', count(*) filter (where s_angenommen),
        'auftrag', count(*) filter (where s_auftrag),
        'verkauft', coalesce(sum(verkauft), 0),
        'kontakte_verkauft', count(*) filter (where s_verkauft),
        'provision', coalesce(sum(provision), 0)) from sel),
    'meta_art', (select jsonb_build_object(
        'sicher', count(*) filter (where meta_art = 'sicher'),
        'abgleich', count(*) filter (where meta_art = 'abgleich')) from sel),
    'quellen', (select coalesce(jsonb_agg(x order by x.leads desc), '[]'::jsonb) from (
        select quelle,
               case when bool_or(meta_art = 'sicher') then 'sicher'
                    when bool_or(meta_art = 'abgleich') then 'abgleich' end as meta_art,
               count(*) as leads,
               count(*) filter (where s_termin) as termin,
               count(*) filter (where s_angenommen) as angenommen,
               count(*) filter (where s_auftrag) as auftrag,
               coalesce(sum(verkauft), 0) as verkauft,
               coalesce(sum(provision), 0) as provision
          from sel group by quelle) x),
    'absagen', (select coalesce(jsonb_agg(x order by x.anzahl desc), '[]'::jsonb) from (
        select rejection_type as grund, count(*) as anzahl
          from sel where rejection_type is not null and not s_auftrag
         group by rejection_type order by count(*) desc limit 8) x),
    -- Meta spend in the same period (OFI already removed in 0062)
    'ausgaben', (select coalesce(sum(spend), 0) from public.meta_ads_daily_marketing where day between p_von and p_bis),
    -- per quarter (whole history), always Meta only – shows whether a house sold via Meta gets cheaper
    'quartale', (select coalesce(jsonb_agg(x order by x.quartal), '[]'::jsonb) from (
        select q.quartal, q.leads, q.termin, q.angenommen, q.auftrag, q.verkauft, q.provision,
               coalesce((select sum(d.spend) from public.meta_ads_daily_marketing d
                          where date_trunc('quarter', d.day) = q.quartal), 0) as ausgaben
          from (select date_trunc('quarter', (angelegt_am at time zone 'Europe/Berlin'))::date as quartal,
                       count(*) as leads,
                       count(*) filter (where s_termin) as termin,
                       count(*) filter (where s_angenommen) as angenommen,
                       count(*) filter (where s_auftrag) as auftrag,
                       coalesce(sum(verkauft), 0) as verkauft,
                       coalesce(sum(provision), 0) as provision
                  from k where meta_art is not null and angelegt_am is not null
                 group by 1) q) x),
    'stand', (select max(stand) from public.acq_importe)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_trichter(date, date, boolean) from public, anon;
grant execute on function public.kennzahlen_trichter(date, date, boolean) to authenticated, service_role;

-- kennzahlen_kurs (from 0086_kennzahlen_kurs.sql, only the Meta source changed)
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
                               from public.meta_ads_daily_marketing d
                              where d.day between v_von and v_bis
                              group by d.day) t
                      group by t.tag) x),
    'erste', jsonb_build_object(
      'auftraege', (select min(auftrag_am) from public.onoffice_auftraege where lower(coalesce(vermarktungsart, '')) = 'kauf'),
      'leads', (select min(tag) from public.kennzahlen_vt_ziele where gruppe = 'verkaeufer'),
      'ausgaben', (select min(day) from public.meta_ads_daily_marketing)));
end;
$$;
revoke all on function public.kennzahlen_kurs() from public, anon;
grant execute on function public.kennzahlen_kurs() to authenticated, service_role;

-- kennzahlen_landkreise (from 0090_main_districts.sql, only the Meta source changed)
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
      from public.meta_ads_daily_marketing d where d.day between p_von and p_bis group by 1 having sum(d.spend) > 0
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

-- kennzahlen_vorschlaege (from 0079_neue_kampagnen_melden.sql, only the Meta source changed)
create or replace function public.kennzahlen_vorschlaege()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_jahr   date := date_trunc('year', current_date)::date;
  v_alle   jsonb;
  v_meta   jsonb;
  v_ziel   jsonb;
  v_out    jsonb := '[]'::jsonb;
  v_hidden int;
  r        record;
  s        jsonb;
  v_rate   numeric;
  v_ziel_n numeric;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  v_alle := public.kennzahlen_trichter(v_jahr, current_date, false);
  v_meta := public.kennzahlen_trichter(v_jahr, current_date, true);
  select jsonb_object_agg(key, wert) into v_ziel from public.kennzahlen_ziele;

  -- 1 funnel steps below target (this year, all sources)
  s := v_alle -> 'schritte';
  for r in select * from (values
      ('lead_termin', (s ->> 'leads')::numeric, (s ->> 'termin')::numeric),
      ('termin_auftrag', (s ->> 'termin')::numeric, (s ->> 'auftrag')::numeric),
      ('lead_auftrag', (s ->> 'leads')::numeric, (s ->> 'auftrag')::numeric)) x(schritt, von, nach) loop
    continue when coalesce(r.von, 0) < 20;
    v_rate := round(100 * r.nach / r.von, 1);
    v_ziel_n := (v_ziel ->> r.schritt)::numeric;
    if v_rate < v_ziel_n then
      v_out := v_out || jsonb_build_object('id', 'engpass:' || r.schritt, 'regel', 'engpass',
        'z', jsonb_build_object('schritt', r.schritt, 'ist', v_rate, 'ziel', v_ziel_n, 'von', r.von, 'nach', r.nach));
    end if;
  end loop;

  -- 2 Meta leads: lead → appointment below target
  s := v_meta -> 'schritte';
  if coalesce((s ->> 'leads')::numeric, 0) >= 20 then
    v_rate := round(100 * (s ->> 'termin')::numeric / (s ->> 'leads')::numeric, 1);
    if v_rate < (v_ziel ->> 'lead_termin')::numeric then
      v_out := v_out || jsonb_build_object('id', 'engpass_meta:lead_termin', 'regel', 'engpass_meta',
        'z', jsonb_build_object('ist', v_rate, 'ziel', (v_ziel ->> 'lead_termin')::numeric,
                                'leads', (s ->> 'leads')::int, 'termin', (s ->> 'termin')::int,
                                'ausgaben', round(coalesce((v_meta ->> 'ausgaben')::numeric, 0))));
    end if;
  end if;

  -- 3 weak Meta sources (≥ 20 leads this year) compared with the best Meta source
  for r in
    with q as (
      select x ->> 'quelle' as quelle, (x ->> 'leads')::int as leads, (x ->> 'termin')::int as termin,
             (x ->> 'auftrag')::int as auftrag, round(100.0 * (x ->> 'auftrag')::int / nullif((x ->> 'leads')::int, 0), 1) as rate
        from jsonb_array_elements(v_alle -> 'quellen') x
       where x ->> 'meta_art' = 'sicher' and (x ->> 'leads')::int >= 20
    ), best as (select * from q order by rate desc, leads desc limit 1)
    select q.*, b.quelle as b_quelle, b.leads as b_leads, b.auftrag as b_auftrag, b.rate as b_rate
      from q, best b
     where q.quelle <> b.quelle and q.rate < (v_ziel ->> 'lead_auftrag')::numeric
     order by q.leads desc limit 2 loop
    v_out := v_out || jsonb_build_object('id', 'quelle:' || r.quelle, 'regel', 'quelle_schwach',
      'z', jsonb_build_object('quelle', r.quelle, 'leads', r.leads, 'termin', r.termin, 'auftrag', r.auftrag, 'rate', r.rate,
                              'ziel', (v_ziel ->> 'lead_auftrag')::numeric,
                              'b_quelle', r.b_quelle, 'b_leads', r.b_leads, 'b_auftrag', r.b_auftrag, 'b_rate', r.b_rate));
  end loop;

  -- 4 expensive running seller-lead ads (one suggestion: the one with the most spend, plus how many more)
  for r in
    with kat as (select campaign_id, kategorie from public.meta_kategorien_alle()),
    laufend as (select distinct ad_id from public.meta_ads_daily_marketing where day >= current_date - 30 and spend > 0),
    a as (
      select x.ad_id, coalesce(x.title, x.ad_name, x.ad_id) as titel, x.campaign_name, k.kategorie,
             x.ausgaben, x.verkaeufer_leads
        from public.kennzahlen_anzeigen x
        join kat k on k.campaign_id = x.campaign_id
       where k.kategorie in ('suchauftrag', 'erstgespraech') and x.ausgaben > 0 and x.letzter_tag >= current_date - 90
    ), avg as (
      select kategorie, sum(ausgaben) / nullif(sum(verkaeufer_leads), 0) as kpl from a group by kategorie
    ), teuer as (
      select a.*, round(avg.kpl, 2) as avg_kpl,
             round(a.ausgaben / nullif(a.verkaeufer_leads, 0), 2) as kpl
        from a join avg using (kategorie)
       where a.ad_id in (select ad_id from laufend) and avg.kpl is not null
         and ((a.verkaeufer_leads > 0 and a.ausgaben / a.verkaeufer_leads > 2 * avg.kpl)
              or (a.verkaeufer_leads = 0 and a.ausgaben >= 2 * avg.kpl))
    )
    select t.*, (select count(*) from teuer) - 1 as weitere from teuer t order by t.ausgaben desc limit 1 loop
    v_out := v_out || jsonb_build_object('id', 'anzeige:' || r.ad_id, 'regel', 'anzeige_teuer',
      'z', jsonb_build_object('titel', r.titel, 'kampagne', r.campaign_name, 'kategorie', r.kategorie,
                              'ausgaben', round(r.ausgaben), 'leads', r.verkaeufer_leads, 'kpl', r.kpl,
                              'avg_kpl', r.avg_kpl, 'weitere', r.weitere));
  end loop;

  -- 5 house-ad campaigns above the CPM limit (last 30 days, at least 50 € spend)
  for r in
    select d.campaign_id, max(n.campaign_name) as name, round(sum(d.spend)) as ausgaben,
           round(1000 * sum(d.spend) / nullif(sum(d.impressions), 0), 2) as cpm
      from public.meta_ads_daily_marketing d
      join public.meta_kategorien_alle() k on k.campaign_id = d.campaign_id and k.kategorie = 'haus'
      left join public.meta_ads n on n.ad_id = d.ad_id
     where d.day >= current_date - 30
     group by d.campaign_id
    having sum(d.spend) >= 50 and 1000 * sum(d.spend) / nullif(sum(d.impressions), 0) > 20
     order by 3 desc limit 3 loop
    v_out := v_out || jsonb_build_object('id', 'cpm:' || r.campaign_id, 'regel', 'cpm_haus',
      'z', jsonb_build_object('kampagne', r.name, 'cpm', r.cpm, 'ausgaben', r.ausgaben, 'grenze', 20));
  end loop;

  -- 6 chance: tip-givers / referrals (this year, at least 5 leads, more than twice the average rate)
  for r in
    with q as (
      select x ->> 'quelle' as quelle, (x ->> 'leads')::int as leads, (x ->> 'auftrag')::int as auftrag
        from jsonb_array_elements(v_alle -> 'quellen') x where x ->> 'quelle' ~* 'tippgeber|empfehlung'
    )
    select sum(leads) as leads, sum(auftrag) as auftrag, string_agg(quelle, ', ' order by leads desc) as quellen,
           round(100.0 * sum(auftrag) / nullif(sum(leads), 0), 1) as rate,
           round(100.0 * ((v_alle -> 'schritte') ->> 'auftrag')::numeric / nullif(((v_alle -> 'schritte') ->> 'leads')::numeric, 0), 1) as schnitt
      from q
    having sum(leads) >= 5 loop
    if r.rate > 2 * r.schnitt then
      v_out := v_out || jsonb_build_object('id', 'chance:tippgeber', 'regel', 'chance',
        'z', jsonb_build_object('leads', r.leads, 'auftrag', r.auftrag, 'rate', r.rate, 'schnitt', r.schnitt, 'quellen', r.quellen));
    end if;
  end loop;

  -- 7 data gaps in the nightly feeds
  for r in select * from (values
      ('meta', (select max(day)::timestamptz from public.meta_ads_daily_marketing)),
      ('vibetrack', (select max(ts) from public.vibetrack_conversions)),
      ('onoffice', (select max(synced_at) from public.onoffice_auftraege))) x(feed, stand) loop
    if r.stand is null or r.stand < now() - interval '2 days' then
      v_out := v_out || jsonb_build_object('id', 'luecke:' || r.feed, 'regel', 'luecke',
        'z', jsonb_build_object('feed', r.feed, 'stand', r.stand));
    end if;
  end loop;

  -- 8 campaigns with spend in the last 90 days whose category nobody has confirmed yet (new campaigns, 0079)
  for r in
    select count(*) as n, round(sum(z.ausgaben)) as ausgaben,
           string_agg(coalesce(nm.campaign_name, z.campaign_id), ', ' order by z.ausgaben desc) as namen
      from (select d.campaign_id, sum(d.spend) as ausgaben from public.meta_ads_daily_marketing d
             where d.day >= current_date - 90 group by 1 having sum(d.spend) > 0) z
      left join (select distinct on (campaign_id) campaign_id, campaign_name from public.meta_ads
                  where campaign_id is not null order by campaign_id, updated_at desc) nm on nm.campaign_id = z.campaign_id
     where not exists (select 1 from public.meta_kampagnen_kategorie k where k.campaign_id = z.campaign_id)
    having count(*) > 0 loop
    v_out := v_out || jsonb_build_object('id', 'kategorie:offen', 'regel', 'kategorie',
      'z', jsonb_build_object('n', r.n, 'ausgaben', r.ausgaben, 'namen', left(r.namen, 300)));
  end loop;

  -- 9 campaigns with spend in the last 90 days whose district nobody has confirmed yet (0078/0079)
  for r in
    select count(*) as n, round(sum(z.ausgaben)) as ausgaben,
           string_agg(coalesce(nm.campaign_name, z.campaign_id), ', ' order by z.ausgaben desc) as namen
      from (select d.campaign_id, sum(d.spend) as ausgaben from public.meta_ads_daily_marketing d
             where d.day >= current_date - 90 group by 1 having sum(d.spend) > 0) z
      left join (select distinct on (campaign_id) campaign_id, campaign_name from public.meta_ads
                  where campaign_id is not null order by campaign_id, updated_at desc) nm on nm.campaign_id = z.campaign_id
     where not exists (select 1 from public.meta_kampagnen_kreis k where k.campaign_id = z.campaign_id)
    having count(*) > 0 loop
    v_out := v_out || jsonb_build_object('id', 'landkreis:offen', 'regel', 'landkreis',
      'z', jsonb_build_object('n', r.n, 'ausgaben', r.ausgaben, 'namen', left(r.namen, 300)));
  end loop;

  -- hide "not now" and started ones
  select count(*) into v_hidden from public.kennzahlen_vorschlag_status where bis >= current_date and status = 'weg';
  return jsonb_build_object(
    'vorschlaege', (select coalesce(jsonb_agg(v order by n), '[]'::jsonb) from jsonb_array_elements(v_out) with ordinality as e(v, n)
                     where not exists (select 1 from public.kennzahlen_vorschlag_status st
                                        where st.id = v ->> 'id' and st.bis >= current_date)),
    'versteckt', v_hidden,
    'gestartet', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ticket', ticket_key, 'am', am) order by am desc), '[]'::jsonb)
                    from public.kennzahlen_vorschlag_status where status = 'gestartet' and bis >= current_date),
    'stand', jsonb_build_object('akquise', (select max(stand) from public.acq_importe), 'meta', (select max(day) from public.meta_ads_daily_marketing)));
end;
$$;
revoke all on function public.kennzahlen_vorschlaege() from public, anon;
grant execute on function public.kennzahlen_vorschlaege() to authenticated, service_role;

revoke all on public.kennzahlen_monat, public.kennzahlen_kampagnen, public.kennzahlen_anzeigen from anon, authenticated;
grant select on public.kennzahlen_monat, public.kennzahlen_kampagnen, public.kennzahlen_anzeigen to service_role;

-- 4. Marketing › Ads: marketing by default, all on request (from 0089)
create or replace function public.meta_ads_search(
  p_search   text    default null,
  p_state    text    default 'all',     -- all · running · paused · completed · archived · issue
  p_category text    default 'marketing', -- marketing (all but personal, 0091) · all · seller · one category · none
  p_order    text    default 'best',    -- best · leads · spend · newest
  p_page     integer default 1
)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_page_size constant integer := 40;
  v_page    integer := greatest(coalesce(p_page, 1), 1);
  v_search  text := nullif(btrim(coalesce(p_search, '')), '');
  v_state   text := coalesce(nullif(p_state, ''), 'all');
  v_cat     text := coalesce(nullif(p_category, ''), 'marketing');
  v_order   text := coalesce(nullif(p_order, ''), 'best');
  v_measure text;
  v_res     jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  v_measure := case
                 when v_cat = 'personal' then 'applications'
                 when v_cat in ('retargeting', 'haus') then 'clicks'
                 when v_cat = 'vertrauen' then 'cpm'
                 else 'seller'
               end;

  with spend as (
    select d.ad_id, sum(d.spend) as spend, sum(d.impressions) as impressions, sum(d.link_clicks) as link_clicks,
           sum(d.leads) as meta_leads, min(d.day) as first_day, max(d.day) as last_day
      from public.meta_ads_daily d group by 1
  ), leads as (
    select meta_ad_id as ad_id,
           count(*) filter (where gruppe = 'verkaeufer') as seller_leads,
           count(*) filter (where gruppe = 'kaeufer') as buyer_leads,
           count(*) filter (where gruppe = 'recruiting') as applications
      from public.kennzahlen_vt_ziele where meta_ad_id is not null group by 1
  ), base as (
    select m.ad_id, m.ad_name, m.adset_name, m.campaign_id, m.campaign_name, m.status, m.effective_status, m.end_time,
           m.created_time, m.title, m.body, m.link_url, m.format, m.bilder_anzahl as image_count, m.cta,
           m.bild_pfad as picture_path,
           k.kategorie as category, coalesce(k.bestaetigt, false) as category_confirmed,
           case
             when coalesce(m.effective_status, m.status) in ('ARCHIVED', 'DELETED') then 'archived'
             when m.end_time is not null and m.end_time < now() then 'completed'
             when coalesce(m.effective_status, m.status) in ('PAUSED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED') then 'paused'
             when coalesce(m.effective_status, m.status) = 'ACTIVE' then 'running'
             else 'issue'
           end as state,
           s.first_day, s.last_day,
           coalesce(s.spend, 0) as spend, coalesce(s.impressions, 0) as impressions,
           coalesce(s.link_clicks, 0) as link_clicks, coalesce(s.meta_leads, 0) as meta_leads,
           coalesce(l.seller_leads, 0) as seller_leads, coalesce(l.buyer_leads, 0) as buyer_leads,
           coalesce(l.applications, 0) as applications
      from public.meta_ads m
      left join spend s on s.ad_id = m.ad_id
      left join leads l on l.ad_id = m.ad_id
      left join public.meta_kategorien_alle() k on k.campaign_id = m.campaign_id
  ), filtered as (
    select b.*,
           round(b.spend / nullif(b.seller_leads, 0), 2) as cost_per_seller_lead,
           round(b.spend / nullif(b.applications, 0), 2) as cost_per_application,
           round(b.spend / nullif(b.link_clicks, 0), 2) as cost_per_click,
           round(b.spend * 1000 / nullif(b.impressions, 0), 2) as cpm,
           round(100.0 * b.link_clicks / nullif(b.impressions, 0), 2) as ctr_percent,
           case v_measure
             when 'seller'       then b.seller_leads >= 3
             when 'applications' then b.applications >= 3
             when 'clicks'       then b.link_clicks >= 100
             else b.impressions >= 10000
           end as qualified
      from base b
     where (v_cat = 'all'
            or (v_cat = 'marketing' and b.category is distinct from 'personal')
            or (v_cat = 'seller' and b.category in ('suchauftrag', 'erstgespraech'))
            or (v_cat = 'none' and b.category is null)
            or b.category = v_cat)
       and (v_search is null
            or concat_ws(' ', b.ad_id, b.ad_name, b.adset_name, b.campaign_name, b.title, b.body) ilike '%' || v_search || '%')
  ), scored as (
    select f.*,
           case v_measure
             when 'seller'       then f.cost_per_seller_lead
             when 'applications' then f.cost_per_application
             when 'clicks'       then f.cost_per_click
             else f.cpm
           end as score
      from filtered f
  ), in_state as (
    select s.* from scored s where v_state = 'all' or s.state = v_state
  ), ranked as (
    select i.*,
           case when i.qualified then rank() over (partition by i.qualified order by i.score asc nulls last) end as best_rank,
           row_number() over (
             order by
               case when v_order = 'best' then (case when i.qualified then 0 else 1 end) end,
               case when v_order = 'best' then i.score end asc nulls last,
               case when v_order = 'leads' then (case v_measure when 'applications' then i.applications
                                                                when 'clicks' then i.link_clicks
                                                                when 'cpm' then i.impressions
                                                                else i.seller_leads end) end desc nulls last,
               case when v_order = 'newest' then i.created_time end desc nulls last,
               i.spend desc, i.ad_id
           ) as rn
      from in_state i
  )
  select jsonb_build_object(
           'measure', v_measure,
           'page', v_page,
           'page_size', v_page_size,
           'total', (select count(*) from in_state),
           'counts', (select jsonb_build_object(
                               'all', count(*),
                               'running', count(*) filter (where state = 'running'),
                               'paused', count(*) filter (where state = 'paused'),
                               'completed', count(*) filter (where state = 'completed'),
                               'archived', count(*) filter (where state = 'archived'),
                               'issue', count(*) filter (where state = 'issue'))
                        from scored),
           'non_marketing', (select count(*) from base b where b.category = 'personal'
                               and (v_search is null
                                    or concat_ws(' ', b.ad_id, b.ad_name, b.adset_name, b.campaign_name, b.title, b.body) ilike '%' || v_search || '%')),
           'status_known', (select count(*) filter (where effective_status is not null) > 0 from public.meta_ads),
           'rows', coalesce((
             select jsonb_agg(to_jsonb(r) - 'rn' - 'campaign_id' - 'status' order by r.rn)
               from ranked r
              where r.rn > (v_page - 1) * v_page_size and r.rn <= v_page * v_page_size), '[]'::jsonb))
    into v_res;
  return v_res;
end;
$$;
revoke all on function public.meta_ads_search(text, text, text, text, integer) from public, anon;
grant execute on function public.meta_ads_search(text, text, text, text, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
