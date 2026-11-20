-- =====================================================================
-- intern-wich-immobilien – WICH-3.2 🔒 Vertrauliche Tickets (Datenschutz)
--
--  * Häkchen „🔒 Vertraulich“ an jedem Ticket (WICH, IT, AUF): dann sehen es NUR die Beteiligten –
--    Ersteller:in, Verantwortliche:r, Prüfer:in, hinzugefügte Personen (bei IT-Tickets zusätzlich die Admins,
--    weil die IT das Problem bearbeitet). Auch Admins sonst nicht.
--  * Unteraufgaben eines vertraulichen Tickets sind automatisch vertraulich (auch beim späteren Setzen/Aufheben); wer am Haupt-Ticket beteiligt ist,
--    sieht auch die Unteraufgaben.
--  * Setzen/aufheben: Ersteller:in, Verantwortliche:r (und Admins, wenn sie das Ticket sehen). Steht im Verlauf.
--  * Im Admin-Protokoll erscheint bei vertraulichen Tickets statt des Titels nur „🔒“.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0020.
-- =====================================================================

alter table public.it_tickets add column if not exists confidential boolean not null default false;

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file',
  'assignee', 'due', 'participant_added', 'participant_removed', 'subticket', 'reviewer', 'confidential'));

-- Ist das Ticket (oder sein Haupt-Ticket) vertraulich?
create or replace function public.ticket_is_confidential(p_ticket uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select t.confidential or coalesce(p.confidential, false)
                     from public.it_tickets t left join public.it_tickets p on p.id = t.parent_id
                    where t.id = p_ticket), false);
$$;

-- Sichtbarkeit: alle – außer vertraulich, dann nur Beteiligte (am Ticket oder am Haupt-Ticket; bei IT auch Admins)
create or replace function public.ticket_visible_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles pr where pr.id = p_user and pr.is_active)
     and exists (
       select 1 from public.it_tickets t
        where t.id = p_ticket
          and (   not public.ticket_is_confidential(t.id)
               or public.ticket_involved(t.id, p_user)
               or (t.parent_id is not null and public.ticket_involved(t.parent_id, p_user))
               or (t.series = 'IT' and public.has_role(p_user, 'admin'))));
$$;

-- (Sichtbarkeit über das Haupt-Ticket steckt jetzt in ticket_visible_direct – sonst wäre eine vertrauliche
--  Unteraufgabe eines offenen Tickets für alle sichtbar.)
create or replace function public.ticket_visible_to(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.ticket_visible_direct(p_ticket, p_user);
$$;

-- Admin-Protokoll: bei vertraulichen Tickets kein Titel
create or replace function public.it_log(p_action text, p_ticket uuid, p_as uuid, p_details jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor, action, entity, entity_id, details)
  select auth.uid(), p_action, 'it_tickets', t.key,
         p_details || jsonb_build_object('key', t.key,
                                         'title', case when public.ticket_is_confidential(t.id) then '🔒' else t.title end,
                                         'as_user', case when p_as is distinct from auth.uid() then p_as end)
    from public.it_tickets t where t.id = p_ticket;
$$;
revoke execute on function public.it_log(text, uuid, uuid, jsonb) from public, anon, authenticated;

-- Vertraulich setzen / aufheben
create or replace function public.it_set_confidential(p_ticket uuid, p_on boolean, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  o public.it_tickets;
begin
  select * into o from public.it_tickets where id = p_ticket for update;
  if o.id is null or not public.can_view_ticket(p_ticket) or not public.ticket_visible_to(p_ticket, v_who)
     or not public.ticket_can_add_people(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  if o.confidential = coalesce(p_on, false) then
    return;
  end if;
  update public.it_tickets set confidential = coalesce(p_on, false), updated_at = now() where id = p_ticket;
  -- Unteraufgaben folgen dem Haupt-Ticket
  update public.it_tickets set confidential = coalesce(p_on, false) where parent_id = p_ticket;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'confidential', o.confidential::text, coalesce(p_on, false)::text);
  perform public.it_log('ticket_confidential', p_ticket, v_who, jsonb_build_object('on', coalesce(p_on, false)));
end;
$$;

-- Anlegen: + p_confidential
drop function if exists public.it_report(text, text, text, jsonb, text, uuid);
drop function if exists public.it_task(text, text, text, date, uuid, uuid[], uuid, uuid);
drop function if exists public.it_create(text, text, text, text, uuid, date, uuid[], uuid);
drop function if exists public.it_subticket(uuid, text, text, text, date, uuid, uuid, uuid);

create or replace function public.it_report(
  p_title text, p_description text, p_category text, p_answers jsonb, p_priority text, p_as uuid default null, p_confidential boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v public.it_tickets;
begin
  insert into public.it_tickets (series, title, description, category, answers, priority, reporter, created_by, confidential)
  values ('IT', trim(p_title), coalesce(p_description, ''), p_category, coalesce(p_answers, '{}'::jsonb),
          coalesce(p_priority, 'normal'), v_who, auth.uid(), coalesce(p_confidential, false))
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v.priority);
  perform public.notify_ticket(public.active_admin_ids(), 'ticket_new', v.id, auth.uid());
  perform public.it_log('ticket_report', v.id, v_who);
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

create or replace function public.it_task(
  p_title text, p_description text, p_priority text, p_due date, p_assignee uuid,
  p_participants uuid[] default '{}', p_as uuid default null, p_reviewer uuid default null, p_confidential boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_for uuid := coalesce(p_assignee, v_who);
  v_rev uuid;
  v public.it_tickets;
begin
  perform public.it_require_person(v_for);
  v_rev := public.it_clean_reviewer(p_reviewer, v_for);
  insert into public.it_tickets (series, title, description, priority, due_date, reporter, assignee, reviewer, created_by, confidential)
  values ('AUF', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), p_due, v_who, v_for, v_rev, auth.uid(), coalesce(p_confidential, false))
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v_for::text);
  if v_for <> v_who then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  if v_rev is not null and v_rev <> v_who then
    perform public.notify_ticket(array[v_rev], 'ticket_added', v.id, auth.uid());
  end if;
  perform public.it_participants_add(v.id, p_participants, v_who);
  perform public.it_log('ticket_task', v.id, v_who);
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

create or replace function public.it_create(
  p_title text, p_description text, p_priority text, p_status text,
  p_assignee uuid default null, p_due date default null, p_participants uuid[] default '{}', p_reviewer uuid default null, p_confidential boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.it_tickets;
  v_for uuid := coalesce(p_assignee, auth.uid());
  v_rev uuid;
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2'
     or not (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'management')) then
    raise exception 'not allowed';
  end if;
  perform public.it_require_person(v_for);
  v_rev := public.it_clean_reviewer(p_reviewer, v_for);
  -- mit Prüfer:in kann ein neues Ticket nicht direkt „erledigt“ sein
  if v_rev is not null and p_status = 'erledigt' and v_rev <> auth.uid() then
    p_status := 'pruefung';
  end if;
  insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, reviewer, due_date, created_by, done_at, confidential)
  values ('WICH', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), coalesce(p_status, 'neu'),
          auth.uid(), v_for, v_rev, p_due, auth.uid(), case when p_status = 'erledigt' then now() end, coalesce(p_confidential, false))
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v.id, auth.uid(), 'created', v.status);
  if v_for <> auth.uid() then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  if v_rev is not null and v_rev <> auth.uid() then
    perform public.notify_ticket(array[v_rev], 'ticket_added', v.id, auth.uid());
  end if;
  perform public.it_participants_add(v.id, p_participants, auth.uid());
  perform public.it_log('ticket_create', v.id, auth.uid());
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

create or replace function public.it_subticket(
  p_parent uuid, p_title text, p_description text, p_priority text, p_due date, p_assignee uuid,
  p_as uuid default null, p_reviewer uuid default null, p_confidential boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  p public.it_tickets;
  v public.it_tickets;
  v_for uuid;
  v_rev uuid;
begin
  select * into p from public.it_tickets where id = p_parent;
  if p.id is null or not public.can_view_ticket(p_parent) or not public.ticket_can_manage(p_parent, v_who) then
    raise exception 'not allowed';
  end if;
  if p.parent_id is not null then
    raise exception 'invalid parent';
  end if;
  v_for := coalesce(p_assignee, case when p.series <> 'IT' then v_who end);
  if v_for is not null then
    perform public.it_require_person(v_for);
  end if;
  v_rev := public.it_clean_reviewer(p_reviewer, v_for);
  insert into public.it_tickets (series, parent_id, title, description, priority, due_date, reporter, assignee, reviewer, created_by, confidential)
  values (p.series, p.id, trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), p_due, v_who, v_for, v_rev, auth.uid(), coalesce(p_confidential, false) or p.confidential)
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', p.key),
         (p.id, auth.uid(), nullif(v_who, auth.uid()), 'subticket', v.key);
  if p.status = 'erledigt' then
    update public.it_tickets set status = 'in_arbeit', done_at = null, updated_at = now() where id = p.id;
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
    values (p.id, auth.uid(), nullif(v_who, auth.uid()), 'status', 'erledigt', 'in_arbeit');
  end if;
  if v_for is not null and v_for <> v_who then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  if v_rev is not null and v_rev <> v_who then
    perform public.notify_ticket(array[v_rev], 'ticket_added', v.id, auth.uid());
  end if;
  perform public.it_log('ticket_sub', v.id, v_who, jsonb_build_object('parent', p.key));
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'ticket_is_confidential(uuid)', 'ticket_visible_direct(uuid, uuid)', 'ticket_visible_to(uuid, uuid)',
    'it_set_confidential(uuid, boolean, uuid)',
    'it_report(text, text, text, jsonb, text, uuid, boolean)',
    'it_task(text, text, text, date, uuid, uuid[], uuid, uuid, boolean)',
    'it_create(text, text, text, text, uuid, date, uuid[], uuid, boolean)',
    'it_subticket(uuid, text, text, text, date, uuid, uuid, uuid, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
