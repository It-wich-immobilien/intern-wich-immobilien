-- =====================================================================
-- intern-wich-immobilien – Anton watches the ad videos (WICH-7.5, Caleb 09.12.2026)
--
--  Since 09.12.2026 our Meta key has the page permissions (pages_show_list, pages_read_engagement) and the system user
--  a right on page 798466480024491: the page hands out a page key, and with it Meta gives the video file.
--  The nightly Meta fetch (deploy/kennzahlen_meta.py) now also:
--    - stores which video an ad shows (video_id) and from which page (video_seite),
--    - downloads each NEW video once, cuts 4 still frames (beginning, ¼, ½, ¾) with ffmpeg, puts them into ONE picture
--      (2 × 2) in the private bucket meta-anzeigen (video_bild_pfad), notes the length, and deletes the video again.
--  Anton gets that 2 × 2 picture instead of only the cover. "Watch video" in Wich Intern plays the real file.
--  Ad material only – no customer data.
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0086.
-- =====================================================================

alter table public.meta_ads add column if not exists video_id         text;
alter table public.meta_ads add column if not exists video_seite      text;         -- Facebook page the ad runs from
alter table public.meta_ads add column if not exists video_laenge     numeric;      -- seconds
alter table public.meta_ads add column if not exists video_bild_pfad  text;         -- 2 × 2 still frames in bucket meta-anzeigen
alter table public.meta_ads add column if not exists video_quelle     text;         -- video_id the frames were made from
alter table public.meta_ads add column if not exists video_geladen_am timestamptz;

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
       m.video_bild_pfad, m.video_laenge
  from ausgaben a
  left join leads l on l.ad_id = a.ad_id
  left join public.meta_ads m on m.ad_id = a.ad_id;

notify pgrst, 'reload schema';
