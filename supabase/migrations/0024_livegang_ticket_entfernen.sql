-- =====================================================================
-- intern-wich-immobilien – Ticket „Livegang Wich Immobilien Intern (WICH-1.4)“ wieder entfernen
--
--  * Dieses Ticket und seine 12 Unteraufgaben hatte 0020 angelegt, ohne dass es so besprochen war.
--    Entscheidung Caleb (20.11.2026): Es werden nur Tickets angelegt, die besprochen sind (WICH-1 bis WICH-4
--    und die Teilschritte von WICH-3).
--  * Gelöscht wird nur genau dieses Ticket mit seinen Unteraufgaben (Verlauf, Kommentare, Benachrichtigungen
--    hängen daran und gehen mit). Das Admin-Protokoll bleibt unverändert.
--  * Gibt es das Ticket nicht (z. B. in wich-prod), passiert nichts.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0023.
-- =====================================================================

do $$
declare
  v_live uuid := (select id from public.it_tickets
                   where series = 'WICH' and parent_id is null
                     and title = 'Livegang Wich Immobilien Intern (WICH-1.4)');
begin
  if v_live is null then
    return;
  end if;
  delete from public.it_tickets where parent_id = v_live;  -- Unteraufgaben zuerst (Haupt-Ticket ist geschützt)
  delete from public.it_tickets where id = v_live;
end;
$$;
