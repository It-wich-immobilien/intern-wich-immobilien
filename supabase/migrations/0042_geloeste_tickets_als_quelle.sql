-- =====================================================================
-- 0042 – Felix lernt aus gelösten IT-Tickets (WICH-6.1)
-- =====================================================================
-- Entscheidung Caleb, 27.11.2026: Felix sucht bei technischen Problemen nicht nur im Wiki, sondern auch in
-- erledigten IT-Tickets mit eingetragener Lösung (Lösungsgedächtnis, 0041) und schlägt diese Lösung vor.
-- Datenschutz:
--   - nie vertrauliche oder gelöschte Tickets
--   - an die KI gehen nur Bereich, Ursache und Lösung – Titel und Ticketnummer nur, wenn die fragende Person
--     das Ticket selbst sehen darf (sonst „ein früher gelöstes IT-Ticket“). Keine Namen, keine Beschreibung.
--   - gesucht wird in Titel, Beschreibung, Ursache und Lösung
-- Protokoll: neue Aktion 'ticket_solution' (Lösung aus gelöstem Ticket gezeigt).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0041.
-- =====================================================================

create or replace function public.ai_search_solutions(p_terms text, p_limit int default 3)
returns table (id uuid, key text, title text, category text, cause text, solution text, done_at timestamptz, visible boolean, rank real)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  with words as (
    select distinct lower(w) as w
      from regexp_split_to_table(coalesce(p_terms, ''), '[^[:alnum:]äöüÄÖÜß]+') w
     where length(w) >= 3
     limit 20
  ),
  q as (
    select to_tsquery('german', string_agg(quote_literal(w) || ':*', ' | ')) as german_q
      from words
  ),
  hits as (
    select t.id, t.key, t.title, t.category, t.cause, t.solution, t.done_at,
           ts_rank_cd(
             setweight(to_tsvector('german', coalesce(t.title, '')), 'A') ||
             setweight(to_tsvector('german', coalesce(t.cause, '') || ' ' || coalesce(t.solution, '')), 'B') ||
             setweight(to_tsvector('german', coalesce(t.description, '')), 'C'),
             q.german_q)::real as r
      from public.it_tickets t, q
     where q.german_q is not null
       and t.series = 'IT'
       and t.status = 'erledigt'
       and t.deleted_at is null
       and coalesce(trim(t.solution), '') <> ''
       and not public.ticket_is_confidential(t.id)
       and (to_tsvector('german', coalesce(t.title, '') || ' ' || coalesce(t.description, '') || ' ' ||
                                  coalesce(t.cause, '') || ' ' || coalesce(t.solution, '')) @@ q.german_q)
  )
  select h.id,
         case when public.can_view_ticket(h.id) then h.key end,
         case when public.can_view_ticket(h.id) then h.title end,
         h.category, h.cause, h.solution, h.done_at,
         public.can_view_ticket(h.id),
         h.r
    from hits h
   order by h.r desc, h.done_at desc
   limit least(greatest(coalesce(p_limit, 3), 1), 5);
end;
$$;
revoke all on function public.ai_search_solutions(text, int) from public, anon;
grant execute on function public.ai_search_solutions(text, int) to authenticated, service_role;

-- Protokoll der KI-Agenten: neue Aktion
alter table public.ai_agent_actions drop constraint if exists ai_agent_actions_kind_check;
alter table public.ai_agent_actions add constraint ai_agent_actions_kind_check
  check (kind in ('wiki_fix', 'ticket_solution', 'ticket_suggested', 'ticket_created'));
