-- =====================================================================
-- intern-wich-immobilien – employer & growth ads are marketing again, WICH-7.8 (Caleb 14.12.2026)
--
--  Niclas 13.12.2026: job ads and ads that show the team are marketing too – people see that Wich is growing
--  and trust it. 0091 took them out of the marketing figures; this puts them back.
--
--  - meta_non_marketing_campaigns() returns no campaign any more → meta_ads_daily_marketing = all Meta days.
--    Every figure built on it in 0091 (month, campaign, ad gallery + Anton, funnel, on track, districts,
--    suggestions) counts these campaigns again. The function and the view stay, so a category could be
--    taken out again later without touching the figures.
--  - The category key stays "personal" (only the label changes: "Arbeitgeber & Wachstum"); it is measured
--    like trust: impressions and CPM, applications as extra information.
--  - meta_ads_search: "marketing" = every category; "personal" measured by CPM; non_marketing always 0.
--  - kennzahlen_anzeigen_kategorie: "personal" ordered by spend like every non-lead category.
--  - meta_kreis_vorschlag: an employer campaign without a district in its name is suggested as
--    "Alle Landkreise (übergreifend)" (Caleb 14.12.2026). Confirmed districts are not touched.
--  - Both name suggestions (category, district) read "_" as a space: Meta names like 2026_kronach_eg
--    were not recognised before, because \m…\M treats the underscore as part of a word. The category
--    suggestion also knows the type codes of ME 10: eg, sa, rt.
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0092.
-- =====================================================================

-- 1. no campaign is "not marketing" any more
create or replace function public.meta_non_marketing_campaigns()
returns setof text
language sql stable security definer set search_path = ''
as $$ select null::text where false $$;
revoke all on function public.meta_non_marketing_campaigns() from public, anon, authenticated;
grant execute on function public.meta_non_marketing_campaigns() to service_role;

-- 2. suggestions from the campaign name: underscores count as spaces (both functions);
--    district: employer campaigns without a district → across all districts (from 0090)
create or replace function public.meta_kategorie_vorschlag(p_name text)
returns text
language sql immutable set search_path = ''
as $$
  -- Meta names use underscores (ME 10: 2026_kronach_eg); \m…\M sees "_" as part of a word → spaces first.
  -- 0093: also the type codes of ME 10 – eg (Erstgespräch), sa (Suchauftrag), rt (Retargeting)
  select case
    when x.n ~* 'personal|recruit|bewerb|karriere|stelle|\mjobs?\M|mitarbeiter|ausbildung|azubi|b(ü|ue)ro(kraft|manager)|videograf|fotograf|\mteam\M|arbeitgeber' then 'personal'
    when x.n ~* 'retarget|remarket|\mrt\M' then 'retargeting'
    when x.n ~* 'suchauftrag|investor|mehrfamilien|\mmfh\M|\msa\M' then 'suchauftrag'
    when x.n ~* 'erstgespr|bewertung|wertermittlung|\mleads?\M|\meg\M' then 'erstgespraech'
    when x.n ~* 'vertrauen|bekanntheit|marke|reichweite|awareness|branding' then 'vertrauen'
    when x.n ~* 'haus|objekt|immobilie|expos|verkauf|traffic' then 'haus'
    else null
  end
  from (select replace(p_name, '_', ' ') as n) x;
$$;
revoke all on function public.meta_kategorie_vorschlag(text) from public, anon;
grant execute on function public.meta_kategorie_vorschlag(text) to authenticated, service_role;


create or replace function public.meta_kreis_vorschlag(p_name text)
returns text[]
language sql immutable set search_path = ''
as $$
  select case
    when p_name is null then null
    when coalesce(array_length(k.found, 1), 0) > 0 then k.found
    when k.n ~* '\m(forchheim|wunsiedel|ha(ss|ß)berge|erlangen|schweinfurt|tirschenreuth|hildburghausen|n(ue|ü)rnberg|saalfeld)\M'
      then array['Weitere Landkreise']
    when k.n ~* 'oberfranken|investor|mehrfamilien|\mmfh\M' then array['Alle Landkreise (übergreifend)']
    when public.meta_kategorie_vorschlag(k.n) = 'personal' then array['Alle Landkreise (übergreifend)']
    else null
  end
  from (select n.n, array(select x from unnest(public.wich_main_districts()) x
                            where n.n ~* ('\m' || x || '\M')) as found
          from (select replace(p_name, '_', ' ') as n) n) k;
$$;
grant execute on function public.meta_kreis_vorschlag(text) to authenticated, service_role;

-- 3. gallery per category: "personal" by spend like trust (from 0070)
create or replace function public.kennzahlen_anzeigen_kategorie(p_kat text, p_limit integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) - 'rn' order by x.rn), '[]'::jsonb) into v_res
    from (select row_number() over (
                   order by case when p_kat in ('suchauftrag', 'erstgespraech') then a.verkaeufer_leads end desc nulls last,
                            a.ausgaben desc) as rn,
                 a.ad_id, a.ad_name, a.campaign_name, a.status, a.title, a.body, a.link_url, a.format, a.bilder_anzahl,
                 a.cta, a.bild_pfad, a.ausgaben, a.impressionen, a.link_klicks, a.klickrate_prozent, a.meta_leads,
                 a.verkaeufer_leads, a.kaeufer_leads, a.bewerbungen, a.kosten_je_verkaeufer_lead, a.letzter_tag
            from public.kennzahlen_anzeigen a
            left join public.meta_kategorien_alle() k on k.campaign_id = a.campaign_id
           where a.ausgaben > 0 and a.letzter_tag >= current_date - 90
             and coalesce(k.kategorie, 'ohne') = p_kat
           order by rn
           limit greatest(least(coalesce(p_limit, 30), 100), 1)) x;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_anzeigen_kategorie(text, integer) from public, anon;
grant execute on function public.kennzahlen_anzeigen_kategorie(text, integer) to authenticated, service_role;

-- 4. Marketing › Ads: every category is marketing again (from 0091)
create or replace function public.meta_ads_search(
  p_search   text    default null,
  p_state    text    default 'all',     -- all · running · paused · completed · archived · issue
  p_category text    default 'marketing', -- marketing (= all, 0093) · all · seller · one category · none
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
                 when v_cat in ('retargeting', 'haus') then 'clicks'
                 when v_cat in ('vertrauen', 'personal') then 'cpm'   -- 0093: employer & growth is measured like trust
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
            or v_cat = 'marketing'   -- 0093: every category is marketing again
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
           'non_marketing', 0,   -- 0093: kept for older pages, always 0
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
