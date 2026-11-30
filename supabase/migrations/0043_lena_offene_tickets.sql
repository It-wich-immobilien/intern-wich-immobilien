-- =====================================================================
-- 0043 – KI-Agentin Lena: offene Aufgaben und WICH-Tickets finden (WICH-8)
-- =====================================================================
-- Entscheidung Caleb, 27.11.2026 (AUF für Kolleg:innen per KI: OK von Niclas):
--   Lena legt im KI-Chat Aufgaben (AUF) an – alle dürfen das, für sich und für Kolleg:innen – und
--   WICH-Tickets – nur Admin und Geschäftsführung (wie bisher it_create). Angelegt wird nur per Klick.
-- Bevor Lena etwas vorschlägt, sucht sie ähnliche offene Tickets, damit nichts doppelt entsteht.
-- Diese Funktion liefert sie: nur was die Person ohnehin sehen darf, nie vertrauliche oder gelöschte,
-- offene oder in den letzten 30 Tagen erledigte.
-- Rechte zum Anlegen: unverändert (it_task, it_create, it_subticket) – keine neue Berechtigung.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0042.
-- =====================================================================

create or replace function public.ai_search_open_tickets(p_terms text, p_series text[] default array['AUF', 'WICH'], p_limit int default 5)
returns table (key text, series text, title text, status text, assignee_name text, due_date date, rank real)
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
  )
  select t.key, t.series, t.title, t.status, coalesce(pr.full_name, pr.email), t.due_date,
         ts_rank_cd(setweight(to_tsvector('german', coalesce(t.title, '')), 'A') ||
                    setweight(to_tsvector('german', coalesce(t.description, '')), 'C'), q.german_q)::real
    from public.it_tickets t
    cross join q
    left join public.profiles pr on pr.id = t.assignee
   where q.german_q is not null
     and t.series = any (coalesce(p_series, array['AUF', 'WICH']))
     and t.deleted_at is null
     and (t.status <> 'erledigt' or t.done_at > now() - interval '30 days')
     and not public.ticket_is_confidential(t.id)
     and public.can_view_ticket(t.id)
     and to_tsvector('german', coalesce(t.title, '') || ' ' || coalesce(t.description, '')) @@ q.german_q
   order by 7 desc, t.created_at desc
   limit least(greatest(coalesce(p_limit, 5), 1), 10);
end;
$$;
revoke all on function public.ai_search_open_tickets(text, text[], int) from public, anon;
grant execute on function public.ai_search_open_tickets(text, text[], int) to authenticated, service_role;
