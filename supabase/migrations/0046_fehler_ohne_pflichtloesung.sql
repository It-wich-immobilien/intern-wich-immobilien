-- 0046 Fehler-Tickets ohne Pflicht-Lösung (01.12.2026, Wunsch Niclas)
-- Fehler-Tickets (BUG) lassen sich auch ohne „Was wurde behoben?“ schließen; die Oberfläche erinnert nur daran.
-- IT-Tickets brauchen die Lösung weiterhin (Lösungsgedächtnis für Felix (KI), WICH-6.4).
-- it_update wie in 0045, nur die Pflicht gilt wieder nur für IT.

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
      if o.series = 'IT' and coalesce(trim(coalesce(p_solution, o.solution)), '') = '' then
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
