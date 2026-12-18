-- =====================================================================
-- intern-wich-immobilien – search all Meta ads, WICH-23 (Caleb 10.12.2026)
--
--  "A list of all the ads on Meta: what is paused, what is running, what expired. Best running, top of all time,
--   top of what is running. We can search through."
--
--  New columns on meta_ads (filled by the nightly Meta fetch, read only):
--    effective_status  the delivery status as Ads Manager shows it (an ad can be ACTIVE while its campaign is paused
--                      → CAMPAIGN_PAUSED). Until the next nightly run it is empty; then "status" is used.
--    end_time          earliest end of the ad set or the campaign; past = "completed" (Meta has no "expired" status)
--
--  meta_ads_search(…)  every ad of the account (also without spend) with its figures over its whole run time,
--                      its category (0069) and one state: running · paused · completed · archived · issue
--                      (in review, rejected, with issues). Admins only.
--
--  "Best" uses the measure of the category (Niclas 07.12.2026, 0069), never a mix:
--    seller leads (all, seller, suchauftrag, erstgespraech, none)  cost per seller lead, at least 3 seller leads
--    personal                                                      cost per application, at least 3 applications
--    retargeting, haus                                             cost per link click, at least 100 link clicks
--    vertrauen                                                     CPM, at least 10,000 impressions
--  Ads below the minimum are listed after the ranked ones (one lucky lead must not make an ad "best").
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0088.
-- =====================================================================

alter table public.meta_ads add column if not exists effective_status text;
alter table public.meta_ads add column if not exists end_time         timestamptz;

create or replace function public.meta_ads_search(
  p_search   text    default null,
  p_state    text    default 'all',     -- all · running · paused · completed · archived · issue
  p_category text    default 'all',     -- all · seller (suchauftrag + erstgespraech) · one category · none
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
  v_cat     text := coalesce(nullif(p_category, ''), 'all');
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
