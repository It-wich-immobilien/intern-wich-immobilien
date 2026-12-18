-- =====================================================================
-- intern-wich-immobilien – every AI result in German AND English, WICH-7.2/7.8 (Caleb 08.12.2026)
--
--  "We need both languages of every output; English shows where it is switched on."
--  The AI service translates each result right after it is written (one short extra call) and stores it next to
--  the German one. German stays binding; English is for reading. Older versions keep only German.
--    it_ticket_versions.body_en        the version text in English
--    it_ticket_versions.check_note_en  the checker's note in English
--  Decisions (task 14) keep their English fields in ki_ergebnis_punkte.inhalt.en (like Anton's ad reviews).
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0075.
-- =====================================================================

alter table public.it_ticket_versions add column if not exists body_en text;
alter table public.it_ticket_versions add column if not exists check_note_en text;
