-- 0045 Fehler-Tickets BUG-x (WICH-…, 01.12.2026)
-- Eigene Serie für Fehler in Wich Intern selbst (nicht für Geräte, Passwörter usw. – das bleibt IT).
-- • Melden dürfen alle (it_bug). Verantwortlich ist automatisch die IT-zuständige Person (app_settings.it_assignee).
-- • Sehen dürfen nur Beteiligte (Melder:in, Verantwortliche, Prüfer:in, hinzugefügte Personen) und Admins –
--   Screenshots und Angaben zur Seite können Daten enthalten.
-- • Schließen nur mit „Was wurde behoben?“ (Feld solution, wie bei IT-Tickets).
-- • Vorhandene Tickets lassen sich als Fehler-Ticket verschieben (it_move_to_bug, nur Admins). Die alte Nummer
--   bleibt in old_key: Links und Commits mit der alten Nummer führen weiter zum Ticket.

-- 1. Serie BUG, alte Nummer, Ereignis „verschoben“
alter table public.it_tickets drop constraint if exists it_tickets_series_check;
alter table public.it_tickets add constraint it_tickets_series_check check (series in ('WICH', 'IT', 'AUF', 'IDEE', 'BUG'));
alter table public.it_tickets add column if not exists old_key text;
create index if not exists it_tickets_old_key_idx on public.it_tickets (old_key) where old_key is not null;

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file', 'assignee', 'due',
  'participant_added', 'participant_removed', 'subticket', 'reviewer', 'confidential',
  'deleted', 'restored', 'converted', 'solution', 'moved'));

-- 1b. Nummern nie doppelt vergeben: Eine verschobene Nummer (z. B. WICH-13 → BUG-2) bleibt in old_key belegt,
--     damit Links und Commits mit WICH-13 eindeutig bleiben (Stand 0023, sonst unverändert)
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
    select greatest(
             coalesce((select max(number) from public.it_tickets where series = new.series and parent_id is null), 0),
             coalesce((select max(split_part(old_key, '-', 2)::int) from public.it_tickets
                        where old_key ~ ('^' || new.series || '-\d+$')), 0)
           ) + 1
      into new.number;
    new.sub_number := null;
  end if;
  return new;
end;
$$;

-- 2. Sichtbarkeit: BUG nur für Beteiligte (am Ticket oder Haupt-Ticket) und Admins; sonst unverändert (0030)
create or replace function public.ticket_visible_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles pr where pr.id = p_user and pr.is_active)
     and exists (
       select 1 from public.it_tickets t
        where t.id = p_ticket
          and t.deleted_at is null
          and case
                when t.series = 'BUG' then
                     public.ticket_involved(t.id, p_user)
                  or (t.parent_id is not null and public.ticket_involved(t.parent_id, p_user))
                  or public.has_role(p_user, 'admin')
                else
                     not public.ticket_is_confidential(t.id)
                  or public.ticket_involved(t.id, p_user)
                  or (t.parent_id is not null and public.ticket_involved(t.parent_id, p_user))
                  or (t.series = 'IT' and public.has_role(p_user, 'admin'))
              end);
$$;

-- 3. Ändern: Admins wie bei IT
create or replace function public.ticket_can_manage_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (   (t.series in ('WICH', 'IT', 'IDEE', 'BUG') and public.has_role(p_user, 'admin'))
            or t.assignee = p_user
            or t.reviewer = p_user
            or (t.series in ('AUF', 'IDEE') and t.reporter = p_user))
  );
$$;

-- 4. Benachrichtigen: BUG ohne Verantwortliche → Admins (wie IT)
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
           where t.id = p_ticket and t.series in ('IT', 'BUG') and t.assignee is null
  ) x where u is not null;
$$;
revoke execute on function public.ticket_people(uuid) from public, anon, authenticated;

-- 5. Unteraufgaben: bei BUG wie bei IT ohne automatische Verantwortliche (Stand 0021, sonst unverändert)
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
  v_for := coalesce(p_assignee, case when p.series not in ('IT', 'BUG') then v_who end);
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

-- 6. Schließen nur mit Lösung: IT und BUG (Stand 0041, sonst unverändert)
create or replace function public.it_update(
  p_ticket uuid, p_status text default null, p_priority text default null,
  p_title text default null, p_description text default null,
  p_due date default null, p_clear_due boolean default false, p_assignee uuid default null, p_as uuid default null,
  p_reviewer uuid default null, p_clear_reviewer boolean default false, p_comment text default null,
  p_cause text default null, p_solution text default null)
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
      -- IT-Tickets: Lösung ist Pflicht beim Schließen (Lösungsgedächtnis, WICH-6.4)
      if o.series in ('IT', 'BUG') and coalesce(trim(coalesce(p_solution, o.solution)), '') = '' then
        raise exception 'solution required';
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
    cause       = case when p_cause is not null then nullif(left(trim(p_cause), 4000), '') else cause end,
    solution    = case when p_solution is not null then nullif(left(trim(p_solution), 4000), '') else solution end,
    solution_by = case when p_solution is not null and nullif(trim(p_solution), '') is distinct from solution then v_who else solution_by end,
    solution_at = case when p_solution is not null and nullif(trim(p_solution), '') is distinct from solution then now() else solution_at end,
    updated_at  = now()
  where id = p_ticket
  returning * into n;

  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
  select p_ticket, auth.uid(), nullif(v_who, auth.uid()), x.kind, x.o, x.n
    from (values ('status', o.status, n.status), ('priority', o.priority, n.priority),
                 ('title', o.title, n.title),
                 ('description', left(o.description, 20000), case when o.description <> n.description then left(n.description, 20000) end),
                 ('due', o.due_date::text, coalesce(n.due_date::text, case when o.due_date is not null then '' end)),
                 ('assignee', o.assignee::text, n.assignee::text),
                 ('reviewer', o.reviewer::text, coalesce(n.reviewer::text, case when o.reviewer is not null then '' end)),
                 ('solution', left(o.solution, 200), case when o.solution is distinct from n.solution then coalesce(left(n.solution, 200), '') end)) x(kind, o, n)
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
  elsif row(o.priority, o.title, o.description, o.due_date, o.assignee, o.reviewer, o.cause, o.solution)
        is distinct from row(n.priority, n.title, n.description, n.due_date, n.assignee, n.reviewer, n.cause, n.solution) then
    perform public.it_log('ticket_edit', p_ticket, v_who);
  end if;
end;
$$;

-- 7. Fehler melden
create or replace function public.it_bug(
  p_title text, p_description text, p_answers jsonb, p_priority text, p_as uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_it  uuid := public.it_assignee();
  v public.it_tickets;
begin
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  insert into public.it_tickets (series, title, description, category, answers, priority, reporter, assignee, created_by)
  values ('BUG', trim(p_title), coalesce(p_description, ''), null, coalesce(p_answers, '{}'::jsonb),
          coalesce(p_priority, 'normal'), v_who, v_it, auth.uid())
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v.priority);
  perform public.notify_ticket(case when v_it is not null then array[v_it] else public.active_admin_ids() end,
                               'ticket_new', v.id, auth.uid());
  perform public.it_log('ticket_bug', v.id, v_who);
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;
revoke all on function public.it_bug(text, text, jsonb, text, uuid) from public, anon;
grant execute on function public.it_bug(text, text, jsonb, text, uuid) to authenticated, service_role;

-- 8. Vorhandenes Ticket als Fehler-Ticket verschieben (nur Admins; Haupt-Ticket samt Unteraufgaben)
create or replace function public.it_move_to_bug(p_ticket uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  t public.it_tickets;
  v_num int;
  v_key text;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'not allowed';
  end if;
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.id is null or t.deleted_at is not null or t.parent_id is not null or t.series not in ('WICH', 'IT', 'AUF') then
    raise exception 'not allowed';
  end if;
  perform pg_advisory_xact_lock(hashtext('it_tickets_BUG'));
  select coalesce(max(number), 0) + 1 into v_num from public.it_tickets where series = 'BUG' and parent_id is null;
  update public.it_tickets
     set old_key = coalesce(old_key, key), series = 'BUG', number = v_num,
         assignee = coalesce(assignee, public.it_assignee()), updated_at = now()
   where id = t.id;
  update public.it_tickets
     set old_key = coalesce(old_key, key), series = 'BUG', number = v_num, updated_at = now()
   where parent_id = t.id;
  select key into v_key from public.it_tickets where id = t.id;
  insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
  values (t.id, auth.uid(), 'moved', t.key, v_key);
  perform public.it_log('ticket_moved', t.id, auth.uid(), jsonb_build_object('from', t.key, 'to', v_key));
  return jsonb_build_object('id', t.id, 'key', v_key, 'old_key', t.key);
end;
$$;
revoke all on function public.it_move_to_bug(uuid) from public, anon;
grant execute on function public.it_move_to_bug(uuid) to authenticated, service_role;
