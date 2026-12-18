-- =====================================================================
-- intern-wich-immobilien – AI progress in the log, Anton's scope to choose, WICH-7.5 (Caleb 07.12.2026)
--
--  * ai_agent_actions: new kind "progress" – what an assistant is doing right now, as the server log shows it
--    (start, each round, number check, error with reason, done with duration and cost). Written by the service
--    deploy/ki_team_dienst.py with the secret key; detail = {text, text_en, step}. Shown in the AI log
--    (/ki-team/protokoll and per assistant) and live in the ticket.
--  * ki_fortschritt_get(ticket): the latest progress lines of one ticket – for everyone who may see the ticket.
--  * anton_anzeigen_start(p_umfang): which ads Anton reviews –
--      'laufend'  = active at Meta now OR spent money in the last 30 days (default, also the Monday run)
--      'aktiv'    = only ads active at Meta now
--      'alle_90'  = every ad that cost money in the last 90 days (07.12.2026: 276 ads, ~45 minutes)
--    Stored in route_details.umfang; a change request keeps it.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0065.
-- =====================================================================

alter table public.ai_agent_actions drop constraint if exists ai_agent_actions_kind_check;
alter table public.ai_agent_actions add constraint ai_agent_actions_kind_check
  check (kind in ('wiki_fix', 'ticket_solution', 'ticket_suggested', 'ticket_created', 'ticket_updated', 'progress'));
create index if not exists ai_agent_actions_ticket_idx on public.ai_agent_actions (ticket_id, created_at desc);

create or replace function public.ki_fortschritt_get(p_ticket uuid, p_limit int default 8)
returns table (agent text, detail jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.can_view_ticket(p_ticket) then
    raise exception 'not allowed';
  end if;
  return query
    select a.agent, a.detail, a.created_at
      from public.ai_agent_actions a
     where a.ticket_id = p_ticket and a.kind = 'progress'
     order by a.created_at desc
     limit least(greatest(coalesce(p_limit, 8), 1), 50);
end;
$$;
revoke all on function public.ki_fortschritt_get(uuid, int) from public, anon;
grant execute on function public.ki_fortschritt_get(uuid, int) to authenticated, service_role;

-- Anton's start with a scope (replaces the version without parameter from 0064)
drop function if exists public.anton_anzeigen_start();
create or replace function public.anton_anzeigen_start(p_umfang text default 'laufend')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();      -- null when the server service starts the Monday run
  v_approver uuid;
  v public.it_tickets;
  v_umfang text := case when p_umfang in ('laufend', 'aktiv', 'alle_90') then p_umfang else 'laufend' end;
begin
  if v_me is not null then
    perform public.require_admin_aal2();
    v_approver := v_me;
    update public.ki_assistant_settings set standard_freigabe = v_me where agent = 'anton';
  else
    select standard_freigabe into v_approver from public.ki_assistant_settings where agent = 'anton';
    if v_approver is null then
      raise exception 'Noch niemand hat Anton per Knopf gestartet – keine Freigabe bekannt.';
    end if;
  end if;
  -- one open review at a time: return the open one instead of starting a second
  select * into v from public.it_tickets
   where team_task = 9 and route_writer = 'anton' and deleted_at is null
     and route_step in ('ki', 'pruefung', 'freigabe')
   order by created_at desc limit 1;
  if v.id is not null then
    return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', true);
  end if;

  insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by,
                                 team_task, route_step, route_writer, route_checker, route_approver, route_details, status)
  values ('AUF', 'Anton: Anzeigen bewerten (KW ' || to_char(now() at time zone 'Europe/Berlin', 'IW/IYYY') || ')',
          '', 'normal', v_approver, v_approver, v_me,
          9, 'ki', 'anton', null, v_approver,
          jsonb_build_object('auftrag', 'Bewerte die Anzeigen aus den Daten (Zahlen, Bild, Text) und schlage je Anzeige genau eine Änderung vor.',
                             'gestartet', case when v_me is null then 'automatisch (Montag)' else 'per Knopf' end,
                             'umfang', v_umfang),
          'in_arbeit')
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
  values (v.id, v_me, 'created', v_approver::text), (v.id, v_me, 'route_step', 'ki');
  perform public.it_participants_add(v.id, array[v_approver], v_approver);
  return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', false);
end;
$$;
revoke all on function public.anton_anzeigen_start(text) from public, anon;
grant execute on function public.anton_anzeigen_start(text) to authenticated, service_role;
