-- =====================================================================
-- intern-wich-immobilien – WICH-3.2 Unteraufgaben mit Punkt-Nummer (WICH-3.1, WICH-3.2 …)
--
--  * Entscheidung Caleb (20.11.2026): Unteraufgaben bekommen die Nummer des Haupt-Tickets plus Punkt:
--    Unteraufgaben von WICH-3 → WICH-3.1, WICH-3.2 … (genauso AUF-5.1, IT-2.1). Man sieht an der Nummer,
--    zu welchem Ticket sie gehören; im Titel muss das nicht mehr stehen.
--  * Haupt-Tickets zählen wie bisher (WICH-1, WICH-2 …); Unteraufgaben verbrauchen keine eigene Nummer mehr.
--  * Einmalige Umstellung der vorhandenen Tickets:
--      - Unteraufgaben bekommen Punkt-Nummern (in der Reihenfolge, in der sie angelegt wurden).
--      - Haupt-Tickets werden lückenlos neu durchnummeriert (Reihenfolge bleibt), damit keine Lücken
--        von den alten Unteraufgaben-Nummern bleiben. WICH-1 … WICH-4 bleiben gleich.
--      - „WICH-3.x “ am Anfang von Unteraufgaben-Titeln wird entfernt.
--      - Verlauf und Benachrichtigungen werden auf die neuen Nummern umgeschrieben.
--        Das Admin-Protokoll bleibt unverändert (Protokolle werden nie geändert) – dort stehen alte Nummern.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0022.
-- =====================================================================

alter table public.it_tickets add column if not exists sub_number int;
alter table public.it_tickets drop constraint if exists it_tickets_series_number_key;

-- 1. Neue Nummern berechnen
drop table if exists ticket_renumber;
create temporary table ticket_renumber as
with top as (
  select id, series, key as old_key,
         row_number() over (partition by series order by number) as new_number
    from public.it_tickets where parent_id is null
), sub as (
  select c.id, c.series, c.key as old_key, t.new_number,
         -- Reihenfolge: steht schon „WICH-3.4 …“ im Titel, gilt diese Zahl (so passen unsere Plan-Nummern), sonst Anlage-Reihenfolge
         row_number() over (partition by c.parent_id
                            order by nullif(substring(c.title from '^[A-Z]+-\d+\.(\d+)\s'), '')::int nulls last, c.number) as new_sub
    from public.it_tickets c join top t on t.id = c.parent_id
)
select id, old_key, new_number::int as new_number, null::int as new_sub, series || '-' || new_number as new_key from top
union all
select id, old_key, new_number::int, new_sub::int, series || '-' || new_number || '.' || new_sub from sub;

-- 2. Nummer-Spalte „key“ neu (mit Punkt-Teil)
drop index if exists public.it_tickets_key_idx;
alter table public.it_tickets drop column key;
update public.it_tickets t set number = r.new_number, sub_number = r.new_sub
  from ticket_renumber r where r.id = t.id;
alter table public.it_tickets
  add column key text generated always as (series || '-' || number::text || coalesce('.' || sub_number::text, '')) stored;
create unique index it_tickets_key_idx on public.it_tickets (key);
create unique index if not exists it_tickets_number_idx on public.it_tickets (series, number) where sub_number is null;
create unique index if not exists it_tickets_sub_idx on public.it_tickets (parent_id, sub_number) where parent_id is not null;

-- 3. Texte mit alten Nummern umschreiben (Verlauf, Benachrichtigungen)
update public.it_ticket_events e set new_value = r.new_key
  from ticket_renumber r where e.kind in ('subticket', 'created') and e.new_value = r.old_key and r.old_key <> r.new_key;
update public.notifications n set title = r.new_key || substr(n.title, length(r.old_key) + 1)
  from ticket_renumber r where n.ticket_id = r.id and n.title like r.old_key || ' %' and r.old_key <> r.new_key;

drop table ticket_renumber;

-- 4. „WICH-3.1 “ usw. am Anfang von Unteraufgaben-Titeln entfernen
update public.it_tickets set title = regexp_replace(title, '^WICH-\d+\.\d+\s+', '')
 where parent_id is not null and title ~ '^WICH-\d+\.\d+\s+';

-- 5. Nummern für neue Tickets: Haupt-Ticket = nächste Nummer der Serie, Unteraufgabe = Haupt-Nummer + Punkt
create or replace function public.it_tickets_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  p public.it_tickets;
begin
  if new.parent_id is not null then
    select * into p from public.it_tickets where id = new.parent_id;
    perform pg_advisory_xact_lock(hashtext('it_tickets_sub_' || new.parent_id::text));
    new.number := p.number;
    select coalesce(max(sub_number), 0) + 1 into new.sub_number from public.it_tickets where parent_id = new.parent_id;
  elsif new.number is null then
    perform pg_advisory_xact_lock(hashtext('it_tickets_' || new.series));
    select coalesce(max(number), 0) + 1 into new.number from public.it_tickets where series = new.series and parent_id is null;
    new.sub_number := null;
  end if;
  return new;
end;
$$;
