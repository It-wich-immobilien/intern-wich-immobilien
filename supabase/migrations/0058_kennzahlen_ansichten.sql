-- =====================================================================
-- intern-wich-immobilien – cost per lead per month, campaign and ad (WICH-7.5, Caleb 03.12.2026)
--
--  Three views (saved queries that always show current numbers) on Meta (0056) + VibeTrack (0057):
--    kennzahlen_monat      per month:     spend, Meta leads, VibeTrack leads per group, cost per seller lead
--    kennzahlen_kampagnen  per campaign:  the same, per Meta campaign (recruiting campaigns visible on their own)
--    kennzahlen_anzeigen   per ad:        the same, with headline and text of the ad – what Anton learns from
--  VibeTrack leads are linked to Meta through the IDs VibeTrack stores (vt.campaign / vt.ad = last touch).
--  Only "goal" events count (vibetrack_triggers.ist_ziel), in their group: verkaeufer = main KPI, kaeufer,
--  recruiting. Page visits are not counted as leads.
--  security_invoker: the views use the rights of the reader → admins only, like the tables.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0057.
-- =====================================================================

-- VibeTrack goal conversions with their group (helper view)
create or replace view public.kennzahlen_vt_ziele with (security_invoker = true) as
select c.id, c.ts, (c.ts at time zone 'Europe/Berlin')::date as tag, c.meta_campaign_id, c.meta_ad_id,
       c.utm_source, t.gruppe
  from public.vibetrack_conversions c
  join public.vibetrack_triggers t on t.id = c.trigger_id
 where t.ist_ziel;

-- per month
create or replace view public.kennzahlen_monat with (security_invoker = true) as
with ausgaben as (
  select date_trunc('month', day)::date as monat, sum(spend) as ausgaben, sum(impressions) as impressionen,
         sum(link_clicks) as link_klicks, sum(leads) as meta_leads
    from public.meta_ads_daily group by 1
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

-- per Meta campaign
create or replace view public.kennzahlen_kampagnen with (security_invoker = true) as
with ausgaben as (
  select d.campaign_id, sum(d.spend) as ausgaben, sum(d.impressions) as impressionen, sum(d.link_clicks) as link_klicks,
         sum(d.leads) as meta_leads, min(d.day) as erster_tag, max(d.day) as letzter_tag
    from public.meta_ads_daily d group by 1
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

-- per Meta ad, with its text
create or replace view public.kennzahlen_anzeigen with (security_invoker = true) as
with ausgaben as (
  select d.ad_id, sum(d.spend) as ausgaben, sum(d.impressions) as impressionen, sum(d.link_clicks) as link_klicks,
         sum(d.leads) as meta_leads, min(d.day) as erster_tag, max(d.day) as letzter_tag
    from public.meta_ads_daily d group by 1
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
       round(a.ausgaben / nullif(l.kaeufer_leads, 0), 2) as kosten_je_kaeufer_lead
  from ausgaben a
  left join leads l on l.ad_id = a.ad_id
  left join public.meta_ads m on m.ad_id = a.ad_id;

revoke all on public.kennzahlen_vt_ziele, public.kennzahlen_monat, public.kennzahlen_kampagnen, public.kennzahlen_anzeigen from anon;
grant select on public.kennzahlen_vt_ziele, public.kennzahlen_monat, public.kennzahlen_kampagnen, public.kennzahlen_anzeigen
  to authenticated, service_role;
