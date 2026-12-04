-- =====================================================================
-- intern-wich-immobilien – remove OFI from the KPIs, WICH-7.5 (Caleb + Niclas, 04.12.2026)
--
--  OFI is a different company and does not concern Wich Immobilien. Everything about OFI
--  (VibeTrack events, Meta ads/campaigns, Acquiza sources) is taken out of the KPI data.
--
--  * public.ist_ofi(text): true when the text contains the word "OFI" on its own
--    (case-insensitive; "OFI Ankaufsanfrage", "ofi-ankauf" match, "Profi" does not).
--    The import jobs (kennzahlen_meta.py, kennzahlen_vibetrack.py, acquiza_import.py) use the same rule,
--    so OFI rows are not fetched again.
--  * New VibeTrack group "fremd" (other company): never counted anywhere. The OFI event is moved there.
--  * Existing OFI rows are deleted. Prints how many rows were removed (NOTICE).
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0061.
-- =====================================================================

create or replace function public.ist_ofi(t text)
returns boolean
language sql immutable
as $$ select coalesce(t, '') ~* '\mofi\M' $$;

-- 1. VibeTrack: group "fremd" and the OFI event
alter table public.vibetrack_triggers drop constraint if exists vibetrack_triggers_gruppe_check;
alter table public.vibetrack_triggers add constraint vibetrack_triggers_gruppe_check
  check (gruppe in ('verkaeufer', 'kaeufer', 'recruiting', 'seitenbesuch', 'sonstiges', 'fremd'));

update public.vibetrack_triggers
   set gruppe = 'fremd', ist_ziel = false, updated_at = now()
 where id = 'cmufv7qt2075zv60176qgdjdn' or public.ist_ofi(name);

do $$
declare
  n_vt int; n_tage int; n_ads int; n_kontakte int; n_kq int;
begin
  -- 2. VibeTrack conversions: OFI event, OFI campaign/page, or an OFI Meta campaign (checked before the Meta rows go)
  delete from public.vibetrack_conversions c
   where c.trigger_id in (select id from public.vibetrack_triggers where gruppe = 'fremd')
      or public.ist_ofi(c.event_name) or public.ist_ofi(c.utm_campaign) or public.ist_ofi(c.first_utm_campaign)
      or public.ist_ofi(c.source_page) or public.ist_ofi(c.trigger_page)
      or c.meta_campaign_id in (select campaign_id from public.meta_ads
                                 where public.ist_ofi(campaign_name) or public.ist_ofi(adset_name) or public.ist_ofi(ad_name));
  get diagnostics n_vt = row_count;

  -- 3. Meta: OFI ads (by ad, ad set or campaign name)
  delete from public.meta_ads_daily d
   where d.ad_id in (select ad_id from public.meta_ads
                      where public.ist_ofi(campaign_name) or public.ist_ofi(adset_name) or public.ist_ofi(ad_name));
  get diagnostics n_tage = row_count;
  delete from public.meta_ads
   where public.ist_ofi(campaign_name) or public.ist_ofi(adset_name) or public.ist_ofi(ad_name);
  get diagnostics n_ads = row_count;

  -- 4. Acquiza: contacts from an OFI source, with everything that hangs on them
  create temporary table ofi_kontakte on commit drop as
    select id from public.acq_kontakte where public.ist_ofi(quelle)
    union
    select kontakt_id from public.acq_herkunft
     where public.ist_ofi(quelle) or public.ist_ofi(kampagne) or public.ist_ofi(anzeigengruppe) or public.ist_ofi(anzeige)
    union
    select kontakt_id from public.acq_termine where public.ist_ofi(leadquelle) and kontakt_id is not null;
  delete from public.acq_verkaeufe
   where objekt_id in (select id from public.acq_objekte where kontakt_id in (select id from ofi_kontakte));
  delete from public.acq_termine  where kontakt_id in (select id from ofi_kontakte) or public.ist_ofi(leadquelle);
  delete from public.acq_objekte  where kontakt_id in (select id from ofi_kontakte);
  delete from public.acq_herkunft where kontakt_id in (select id from ofi_kontakte);
  delete from public.acq_kontakte where id in (select id from ofi_kontakte);
  get diagnostics n_kontakte = row_count;
  delete from public.acq_kampagne_quelle where public.ist_ofi(quelle);
  get diagnostics n_kq = row_count;

  raise notice 'OFI entfernt: % VibeTrack-Conversions, % Meta-Tageszeilen, % Meta-Anzeigen, % Acquiza-Kontakte, % Kampagnen-Zuordnungen',
    n_vt, n_tage, n_ads, n_kontakte, n_kq;
end $$;
