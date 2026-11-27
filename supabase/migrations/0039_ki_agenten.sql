-- =====================================================================
-- 0039 – KI-Agenten: Protokoll, was ein Agent getan hat (WICH-6.7)
-- =====================================================================
-- Entscheidung Caleb, 27.11.2026 (Idee von Niclas freigegeben): Jeder KI-Agent erscheint wie eine Person
-- (Name, KI-Porträt mit „KI“-Kennzeichen, Fähigkeit). Erster Agent: Felix (IT-Hilfe im KI-Chat).
-- Die Agenten selbst stehen im Code (web/src/lib/ai/agents.ts); hier steht nur ihr Protokoll.
--
-- Protokolliert wird NUR, was der Agent getan hat – keine Gesprächsinhalte:
--   wiki_fix          Lösung aus dem Wiki gezeigt   (detail: verlinkte Wiki-Seiten)
--   ticket_suggested  Ticket vorgeschlagen          (detail: Bereich, Priorität – kein Titel, kein Text)
--   ticket_created    Ticket angelegt (per Klick)   (ticket_id)
-- Lesen: nur Admins mit Authenticator (Seite „KI-Agenten“ → Agent). Schreiben: nur über ai_agent_log().
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0038.
-- =====================================================================

create table if not exists public.ai_agent_actions (
  id         uuid primary key default gen_random_uuid(),
  agent      text not null check (agent ~ '^[a-z0-9_-]{1,40}$'),
  kind       text not null check (kind in ('wiki_fix', 'ticket_suggested', 'ticket_created')),
  person     uuid references public.profiles(id) on delete set null,
  ticket_id  uuid references public.it_tickets(id) on delete set null,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ai_agent_actions_agent_idx on public.ai_agent_actions (agent, created_at desc);

alter table public.ai_agent_actions enable row level security;
-- keine Richtlinien für authenticated: direkt lesen/schreiben geht nicht, nur über die Funktionen unten
revoke all on public.ai_agent_actions from anon, authenticated;
grant all on public.ai_agent_actions to service_role;

-- Eintrag schreiben (aus dem KI-Chat, mit den Rechten der Person; Person = wer gerade angemeldet ist)
create or replace function public.ai_agent_log(p_agent text, p_kind text, p_ticket uuid default null, p_detail jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- „Ticket angelegt“ nur für Tickets, die die Person selbst gemeldet hat
  if p_ticket is not null and not exists (
    select 1 from public.it_tickets t where t.id = p_ticket and (t.reporter = auth.uid() or t.created_by = auth.uid())
  ) then
    p_ticket := null;
  end if;
  insert into public.ai_agent_actions (agent, kind, person, ticket_id, detail)
  values (p_agent, p_kind, auth.uid(), p_ticket, coalesce(p_detail, '{}'::jsonb));
end;
$$;
revoke all on function public.ai_agent_log(text, text, uuid, jsonb) from public, anon;
grant execute on function public.ai_agent_log(text, text, uuid, jsonb) to authenticated, service_role;

-- Protokoll lesen (nur Admins mit Authenticator), neueste zuerst
create or replace function public.ai_agent_actions_list(p_agent text, p_limit int default 100)
returns table (id uuid, kind text, person_name text, ticket_key text, detail jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select a.id, a.kind, coalesce(pr.full_name, pr.email), t.key, a.detail, a.created_at
      from public.ai_agent_actions a
      left join public.profiles pr on pr.id = a.person
      left join public.it_tickets t on t.id = a.ticket_id
     where a.agent = p_agent
     order by a.created_at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;
revoke all on function public.ai_agent_actions_list(text, int) from public, anon;
grant execute on function public.ai_agent_actions_list(text, int) to authenticated, service_role;

-- Zahlen der letzten 30 Tage (für alle sichtbar: nur Anzahl, keine Personen)
create or replace function public.ai_agent_stats(p_agent text)
returns table (kind text, n bigint)
language sql stable security definer set search_path = ''
as $$
  select a.kind, count(*)
    from public.ai_agent_actions a
   where a.agent = p_agent and a.created_at > now() - interval '30 days' and auth.uid() is not null
   group by a.kind;
$$;
revoke all on function public.ai_agent_stats(text) from public, anon;
grant execute on function public.ai_agent_stats(text) to authenticated, service_role;
