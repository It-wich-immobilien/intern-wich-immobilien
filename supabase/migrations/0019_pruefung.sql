-- =====================================================================
-- intern-wich-immobilien – WICH-3.2 Prüfer:in (Supervisor) und Status „Zur Prüfung“
--
--  * Jedes Ticket kann eine Prüfer:in haben (reviewer) – getrennt von Ersteller:in und verantwortlicher Person.
--    Beispiel: Ticket für mich selbst, Niclas prüft.
--  * Neuer Status „pruefung“ (Zur Prüfung) zwischen „In Arbeit“ und „Erledigt“.
--  * Mit Prüfer:in: NUR die Prüfer:in setzt „Erledigt“ (auch Admins nicht). Die verantwortliche Person
--    schickt „Zur Prüfung“. Zurückschicken durch die Prüfer:in braucht eine Begründung (Kommentar).
--  * Prüfer:in ändern/entfernen: wer das Ticket ändern darf (Ersteller:in, Verantwortliche:r, Admins).
--    Die bisherige Prüfer:in wird benachrichtigt.
--  * Ohne Prüfer:in bleibt alles wie bisher.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0018.
-- =====================================================================

alter table public.it_tickets add column if not exists reviewer uuid references public.profiles (id) on delete set null;
create index if not exists it_tickets_reviewer_idx on public.it_tickets (reviewer, status);

alter table public.it_tickets drop constraint if exists it_tickets_status_check;
alter table public.it_tickets add constraint it_tickets_status_check
  check (status in ('neu', 'in_arbeit', 'wartet', 'pruefung', 'erledigt'));

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file',
  'assignee', 'due', 'participant_added', 'participant_removed', 'subticket', 'reviewer'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added',
  'ticket_review', 'ticket_returned', 'reviewer_removed'));

-- ---------------------------------------------------------------------
-- Rechte: Prüfer:in ist beteiligt und darf das Ticket ändern
-- ---------------------------------------------------------------------
create or replace function public.ticket_involved(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.it_tickets t
                  where t.id = p_ticket and (t.reporter = p_user or t.assignee = p_user or t.reviewer = p_user))
      or exists (select 1 from public.it_ticket_participants p where p.ticket_id = p_ticket and p.user_id = p_user);
$$;

create or replace function public.ticket_can_manage_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (   (t.series in ('WICH', 'IT') and public.has_role(p_user, 'admin'))
            or t.assignee = p_user
            or t.reviewer = p_user
            or (t.series = 'AUF' and t.reporter = p_user))
  );
$$;

create or replace function public.ticket_people(p_ticket uuid)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select t.reporter as u from public.it_tickets t where t.id = p_ticket
    union select t.assignee from public.it_tickets t where t.id = p_ticket
    union select t.reviewer from public.it_tickets t where t.id = p_ticket
    union select p.user_id from public.it_ticket_participants p where p.ticket_id = p_ticket
    union select unnest(public.active_admin_ids()) from public.it_tickets t
           where t.id = p_ticket and t.series = 'IT' and t.assignee is null
  ) x where u is not null;
$$;
revoke execute on function public.ticket_people(uuid) from public, anon, authenticated;

-- Für die Ticket-Seite: + darf die Person „Erledigt“ setzen / ist sie Prüfer:in?
create or replace function public.ticket_rights(p_ticket uuid, p_user uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v uuid := coalesce(p_user, auth.uid());
  t public.it_tickets;
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or (v <> auth.uid() and not public.is_admin()) then
    return jsonb_build_object('manage', false, 'people', false, 'finish', false, 'review', false);
  end if;
  select * into t from public.it_tickets where id = p_ticket;
  return jsonb_build_object(
    'manage', public.ticket_can_manage(p_ticket, v),
    'people', public.ticket_can_add_people(p_ticket, v),
    'finish', public.ticket_can_manage(p_ticket, v) and (t.reviewer is null or t.reviewer = v),
    'review', t.reviewer = v);
end;
$$;

-- Prüfer:in prüfen (intern): aktive Person, nicht gleich der verantwortlichen Person
create or replace function public.it_clean_reviewer(p_reviewer uuid, p_assignee uuid)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_reviewer is null or p_reviewer = p_assignee then
    return null;
  end if;
  perform public.it_require_person(p_reviewer);
  return p_reviewer;
end;
$$;
revoke execute on function public.it_clean_reviewer(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Anlegen: + Prüfer:in
-- ---------------------------------------------------------------------
drop function if exists public.it_task(text, text, text, date, uuid, uuid[], uuid);
create or replace function public.it_task(
  p_title text, p_description text, p_priority text, p_due date, p_assignee uuid,
  p_participants uuid[] default '{}', p_as uuid default null, p_reviewer uuid default null)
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
  insert into public.it_tickets (series, title, description, priority, due_date, reporter, assignee, reviewer, created_by)
  values ('AUF', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), p_due, v_who, v_for, v_rev, auth.uid())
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

drop function if exists public.it_create(text, text, text, text, uuid, date, uuid[]);
create or replace function public.it_create(
  p_title text, p_description text, p_priority text, p_status text,
  p_assignee uuid default null, p_due date default null, p_participants uuid[] default '{}', p_reviewer uuid default null)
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
  insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, reviewer, due_date, created_by, done_at)
  values ('WICH', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), coalesce(p_status, 'neu'),
          auth.uid(), v_for, v_rev, p_due, auth.uid(), case when p_status = 'erledigt' then now() end)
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

drop function if exists public.it_subticket(uuid, text, text, text, date, uuid, uuid);
create or replace function public.it_subticket(
  p_parent uuid, p_title text, p_description text, p_priority text, p_due date, p_assignee uuid,
  p_as uuid default null, p_reviewer uuid default null)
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
  insert into public.it_tickets (series, parent_id, title, description, priority, due_date, reporter, assignee, reviewer, created_by)
  values (p.series, p.id, trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), p_due, v_who, v_for, v_rev, auth.uid())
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

-- ---------------------------------------------------------------------
-- Ändern: Prüfregeln
-- ---------------------------------------------------------------------
drop function if exists public.it_update(uuid, text, text, text, text, date, boolean, uuid, uuid);
create or replace function public.it_update(
  p_ticket uuid, p_status text default null, p_priority text default null,
  p_title text default null, p_description text default null,
  p_due date default null, p_clear_due boolean default false, p_assignee uuid default null, p_as uuid default null,
  p_reviewer uuid default null, p_clear_reviewer boolean default false, p_comment text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  o public.it_tickets;
  n public.it_tickets;
  v_rev uuid;
  v_back boolean;
begin
  select * into o from public.it_tickets where id = p_ticket for update;
  if o.id is null or not public.can_view_ticket(p_ticket) or not public.ticket_can_manage(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  if p_assignee is not null then
    perform public.it_require_person(p_assignee);
  end if;

  -- Prüfer:in nach der Änderung
  v_rev := case when p_clear_reviewer then null
                when p_reviewer is not null then public.it_clean_reviewer(p_reviewer, coalesce(p_assignee, o.assignee))
                else o.reviewer end;

  if p_status is not null and p_status <> o.status then
    -- Erledigt: mit Prüfer:in nur durch die Prüfer:in
    if p_status = 'erledigt' then
      if v_rev is not null and v_rev <> v_who then
        raise exception 'review required';
      end if;
      if exists (select 1 from public.it_tickets c where c.parent_id = p_ticket and c.status <> 'erledigt') then
        raise exception 'open subtickets';
      end if;
    end if;
    -- Zurückschicken durch die Prüfer:in: Begründung nötig
    v_back := o.status = 'pruefung' and p_status <> 'erledigt' and v_who = o.reviewer and v_who is distinct from o.assignee;
    if v_back and coalesce(trim(p_comment), '') = '' then
      raise exception 'reason required';
    end if;
  end if;

  update public.it_tickets set
    status      = coalesce(p_status, status),
    priority    = coalesce(p_priority, priority),
    title       = coalesce(nullif(trim(p_title), ''), title),
    description = coalesce(p_description, description),
    due_date    = case when p_clear_due then null else coalesce(p_due, due_date) end,
    assignee    = coalesce(p_assignee, assignee),
    reviewer    = v_rev,
    done_at     = case when coalesce(p_status, status) = 'erledigt' then coalesce(done_at, now()) else null end,
    updated_at  = now()
  where id = p_ticket
  returning * into n;

  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
  select p_ticket, auth.uid(), nullif(v_who, auth.uid()), x.kind, x.o, x.n
    from (values ('status', o.status, n.status), ('priority', o.priority, n.priority),
                 ('title', o.title, n.title),
                 ('description', null, case when o.description <> n.description then '…' end),
                 ('due', o.due_date::text, coalesce(n.due_date::text, case when o.due_date is not null then '' end)),
                 ('assignee', o.assignee::text, n.assignee::text),
                 ('reviewer', o.reviewer::text, coalesce(n.reviewer::text, case when o.reviewer is not null then '' end))) x(kind, o, n)
   where x.n is not null and x.o is distinct from x.n;

  -- Begründung beim Zurückschicken (oder Kommentar zur Statusänderung) als Kommentar speichern
  if coalesce(trim(p_comment), '') <> '' then
    insert into public.it_ticket_comments (ticket_id, author, acted_by, body)
    values (p_ticket, v_who, nullif(auth.uid(), v_who), trim(p_comment));
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
    values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'comment', left(trim(p_comment), 200));
  end if;

  -- Unteraufgabe wieder geöffnet → Haupt-Ticket „In Arbeit“
  if n.parent_id is not null and o.status = 'erledigt' and n.status <> 'erledigt'
     and exists (select 1 from public.it_tickets p where p.id = n.parent_id and p.status = 'erledigt') then
    update public.it_tickets set status = 'in_arbeit', done_at = null, updated_at = now() where id = n.parent_id;
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
    values (n.parent_id, auth.uid(), nullif(v_who, auth.uid()), 'status', 'erledigt', 'in_arbeit');
  end if;

  -- Benachrichtigungen
  if o.assignee is distinct from n.assignee and n.assignee is not null then
    perform public.notify_ticket(array[n.assignee], 'task_new', p_ticket, auth.uid());
  end if;
  if o.reviewer is distinct from n.reviewer then
    if n.reviewer is not null then
      perform public.notify_ticket(array[n.reviewer], 'ticket_added', p_ticket, auth.uid());
    end if;
    if o.reviewer is not null then
      perform public.notify_ticket(array[o.reviewer], 'reviewer_removed', p_ticket, auth.uid());
    end if;
  end if;
  if o.status is distinct from n.status then
    if n.status = 'pruefung' and n.reviewer is not null then
      perform public.notify_ticket(array[n.reviewer], 'ticket_review', p_ticket, auth.uid());
      perform public.notify_ticket(array_remove(public.ticket_people(p_ticket), n.reviewer), 'ticket_status', p_ticket, auth.uid());
    elsif o.status = 'pruefung' and n.status <> 'erledigt' and v_who = o.reviewer and n.assignee is not null then
      perform public.notify_ticket(array[n.assignee], 'ticket_returned', p_ticket, auth.uid());
      perform public.notify_ticket(array_remove(public.ticket_people(p_ticket), n.assignee), 'ticket_status', p_ticket, auth.uid());
    else
      perform public.notify_ticket(public.ticket_people(p_ticket), 'ticket_status', p_ticket, auth.uid());
    end if;
    perform public.it_log('ticket_status', p_ticket, v_who, jsonb_build_object('from', o.status, 'to', n.status));
  elsif row(o.priority, o.title, o.description, o.due_date, o.assignee, o.reviewer)
        is distinct from row(n.priority, n.title, n.description, n.due_date, n.assignee, n.reviewer) then
    perform public.it_log('ticket_edit', p_ticket, v_who);
  end if;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'ticket_involved(uuid, uuid)', 'ticket_can_manage_direct(uuid, uuid)', 'ticket_rights(uuid, uuid)',
    'it_task(text, text, text, date, uuid, uuid[], uuid, uuid)',
    'it_create(text, text, text, text, uuid, date, uuid[], uuid)',
    'it_subticket(uuid, text, text, text, date, uuid, uuid, uuid)',
    'it_update(uuid, text, text, text, text, date, boolean, uuid, uuid, uuid, boolean, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
