-- =====================================================================
-- intern-wich-immobilien – Meta Ads figures for Anton (KI), WICH-7.5 (decision Caleb + Niclas, 03.12.2026)
--
--  * Meta = which ads: spend, reach, clicks and the events Meta counts, per day and per ad.
--    Leads and what happens after them come from VibeTrack (later migration). The real lead in Meta is the
--    action type "lead".
--  * meta_ads        – one row per ad: names, campaign, status and the ad text (headline, body). Ad texts are
--                      public marketing copy, no personal data; Anton compares them with the results.
--  * meta_ads_daily  – one row per day and ad: the figures. "actions" keeps every event type Meta reports, so
--                      nothing is lost if we later look at other events.
--  * Filled only by the server job deploy/kennzahlen_meta.py (secret key). Read: admins only.
--  * No personal data: Meta only reports totals per ad.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0055.
-- =====================================================================

create table if not exists public.meta_ads (
  ad_id          text primary key,
  ad_name        text,
  adset_id       text,
  adset_name     text,
  campaign_id    text,
  campaign_name  text,
  status         text,           -- ACTIVE, PAUSED, ARCHIVED …
  created_time   timestamptz,
  title          text,           -- headline of the ad
  body           text,           -- main text of the ad
  link_url       text,           -- landing page
  updated_at     timestamptz not null default now()
);

create table if not exists public.meta_ads_daily (
  day                 date   not null,
  ad_id               text   not null,
  campaign_id         text,
  adset_id            text,
  spend               numeric(12, 2) not null default 0,  -- in the account currency (EUR)
  impressions         bigint not null default 0,
  reach               bigint not null default 0,
  clicks              bigint not null default 0,
  link_clicks         bigint not null default 0,
  landing_page_views  bigint not null default 0,
  leads               integer not null default 0,         -- action type "lead" = the real lead (Caleb 03.12.2026)
  actions             jsonb  not null default '{}'::jsonb, -- every action type → count, as Meta reports it
  fetched_at          timestamptz not null default now(),
  primary key (day, ad_id)
);
create index if not exists meta_ads_daily_campaign on public.meta_ads_daily (campaign_id, day);

alter table public.meta_ads enable row level security;
alter table public.meta_ads_daily enable row level security;

drop policy if exists meta_ads_admin_read on public.meta_ads;
create policy meta_ads_admin_read on public.meta_ads for select to authenticated using (public.is_admin());
drop policy if exists meta_ads_daily_admin_read on public.meta_ads_daily;
create policy meta_ads_daily_admin_read on public.meta_ads_daily for select to authenticated using (public.is_admin());

revoke all on public.meta_ads, public.meta_ads_daily from anon;
revoke insert, update, delete on public.meta_ads, public.meta_ads_daily from authenticated;
grant select on public.meta_ads, public.meta_ads_daily to authenticated;
grant all on public.meta_ads, public.meta_ads_daily to service_role;
