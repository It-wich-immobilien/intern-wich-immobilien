-- =====================================================================
-- intern-wich-immobilien – carousels: every card for people and for Anton (WICH-7.5, Caleb 09.12.2026)
--
--  Until now a carousel ad was stored with its FIRST card only. The nightly Meta fetch now also stores every card:
--    karten            [{pfad, titel, text}] – picture in the private bucket meta-anzeigen, headline and text per card
--    karten_bild_pfad  all cards side by side as ONE picture (rows from top left, in card order) – what Anton gets
--    karten_quelle     key of the card set, so unchanged carousels are not loaded again
--  In the app, "Show all cards" opens the cards of a carousel. Ad material only – no customer data.
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0087.
-- =====================================================================

alter table public.meta_ads add column if not exists karten           jsonb;
alter table public.meta_ads add column if not exists karten_bild_pfad text;
alter table public.meta_ads add column if not exists karten_quelle    text;

-- the ad view Anton reads gets the two new columns (columns may only be added at the end of a view)
create or replace view public.kennzahlen_anzeigen with (security_invoker = false) as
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

notify pgrst, 'reload schema';
