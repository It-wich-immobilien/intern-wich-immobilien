-- =====================================================================
-- intern-wich-immobilien – VibeTrack groups corrected (WICH-7.5, decision Caleb 04.12.2026)
--
--  "Lead - Suchauftrag" and "Lead - Investor" are owners answering search-mandate ads
--  ("Wohnhaus in Coburg gesucht", "Investor sucht MFH – passt deins?"), so they are SELLER leads, not buyer leads.
--  Evidence: in the Acquiza export (03.12.2026) all contacts from these sources are owners (owner_lead).
--  "Expose angefragt" stays a buyer event. "OFI Ankaufsanfrage" is unchanged until clarified.
--  The KPI page and its views (0058/0059) use the groups directly, so they update at once.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0059.
-- =====================================================================

update public.vibetrack_triggers
   set gruppe = 'verkaeufer', ist_ziel = true, updated_at = now()
 where id in ('cmsht06uo012bsn01149a1qdk',   -- Lead - Suchauftrag
              'cmsht1fc0012nsn013a98uvu5');  -- Lead - Investor
