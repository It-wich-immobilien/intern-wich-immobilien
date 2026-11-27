-- =====================================================================
-- 0044 – Lena bearbeitet und kommentiert Tickets (WICH-8)
-- =====================================================================
-- Entscheidung Caleb, 27.11.2026: Lena kann im KI-Chat jedes Ticket (IT, AUF, WICH …) über seine Nummer ändern
-- (Status, Priorität, Titel, Beschreibung, verantwortlich, Prüfer:in, Fälligkeit, Beteiligte) oder kommentieren –
-- nur per Klick und nur, was die Person selbst darf (it_update, it_add_people, it_comment prüfen das wie bisher).
-- Hier nur das Protokoll:
--   - neue Aktion 'ticket_updated' (detail: geänderte Felder, ob kommentiert – kein Kommentartext)
--   - ai_agent_log merkt sich das Ticket, wenn die Person es sehen darf (bisher nur selbst gemeldete Tickets)
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0043.
-- =====================================================================

alter table public.ai_agent_actions drop constraint if exists ai_agent_actions_kind_check;
alter table public.ai_agent_actions add constraint ai_agent_actions_kind_check
  check (kind in ('wiki_fix', 'ticket_solution', 'ticket_suggested', 'ticket_created', 'ticket_updated'));

create or replace function public.ai_agent_log(p_agent text, p_kind text, p_ticket uuid default null, p_detail jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- Ticket nur merken, wenn die Person es sehen darf
  if p_ticket is not null and not public.can_view_ticket(p_ticket) then
    p_ticket := null;
  end if;
  insert into public.ai_agent_actions (agent, kind, person, ticket_id, detail)
  values (p_agent, p_kind, auth.uid(), p_ticket, coalesce(p_detail, '{}'::jsonb));
end;
$$;
revoke all on function public.ai_agent_log(text, text, uuid, jsonb) from public, anon;
grant execute on function public.ai_agent_log(text, text, uuid, jsonb) to authenticated, service_role;
