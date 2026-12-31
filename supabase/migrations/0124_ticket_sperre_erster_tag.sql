-- 0124 – WICH-26.2: Sperre am Ticket + erster Tag aus der Übernahme im Verlauf (Niclas 26.12.)
-- 1. Hat ein Ticket eine offene Aufgabe (Bei mir), ändern sich Status, Tag (due_date) und Prüfer nur über die Aufgabe.
--    Direkt am Ticket, auf dem Board oder über Lena (it_update) kommt „planned by task“. Änderungen, die die Aufgabe
--    selbst auslöst (task_sync_ticket) oder andere Regeln im Hintergrund (z. B. Unteraufgabe wieder offen), laufen als
--    Trigger und sind erlaubt (pg_trigger_depth() > 1). Tickets ohne Aufgabe – Calebs eigene – ändern sich wie bisher.
-- 2. task_takeover(): Wird ein Ticket mit kommendem Tag als „in Arbeit“ übernommen, steht der erste Tag im Verlauf
--    (tag_zugesagt). Schon übernommene Aufgaben bekommen den Eintrag nachträglich. Dazu check_state wie in 0123.

create or replace function public.it_tickets_task_lock()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1
     and (new.status is distinct from old.status or new.due_date is distinct from old.due_date or new.reviewer is distinct from old.reviewer)
     and exists (select 1 from public.ticket_questions q where q.ticket_id = new.id and q.kind = 'aufgabe' and q.status <> 'erledigt') then
    raise exception 'planned by task';
  end if;
  return new;
end;
$$;
drop trigger if exists it_tickets_task_lock on public.it_tickets;
create trigger it_tickets_task_lock before update of status, due_date, reviewer on public.it_tickets
  for each row execute function public.it_tickets_task_lock();

-- erster Tag für schon übernommene Aufgaben nachtragen (dev: Übernahme 23.12.)
insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value, at)
select q.ticket_id, q.id, q.asked_to, null, 'tag_zugesagt', null,
       to_char(((q.first_due + time '18:00') at time zone 'Europe/Berlin'), 'YYYY-MM-DD"T"HH24:MI:SSOF'), q.created_at
  from public.ticket_questions q
 where q.kind = 'aufgabe' and q.first_due is not null and q.ticket_id is not null
   and not exists (select 1 from public.ticket_history h where h.question_id = q.id and h.what = 'tag_zugesagt');

create or replace function public.task_takeover()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  v_today date := (now() at time zone 'Europe/Berlin')::date;
  v_it uuid;
  v_status text;
  v_due timestamptz;
  v_n jsonb := '{}'::jsonb;
  c_auf int := 0; c_wartet int := 0; c_arbeit int := 0; c_frei int := 0; c_kaputt int := 0;
  v_before int;
  v_q uuid;
begin
  select count(*) into v_before from public.it_tickets where deleted_at is null;
  -- IT & KI: an active admin without the management role
  select r.user_id into v_it
    from public.user_roles r join public.profiles p on p.id = r.user_id
   where r.role = 'admin' and p.is_active and not public.has_role(r.user_id, 'management')
   order by p.id limit 1;

  for t in
    select x.*,
           case when x.series = 'BUG' then x.reporter else x.reviewer end as gf
      from public.it_tickets x
     where x.deleted_at is null and x.status <> 'erledigt'
       and ((x.series = 'WICH' and public.has_role(x.reviewer, 'management'))
            or (x.series = 'BUG' and public.has_role(x.reporter, 'management')))
       and not exists (select 1 from public.ticket_questions q where q.ticket_id = x.id and q.kind = 'aufgabe')
     order by x.created_at
  loop
    if t.series = 'WICH' and t.status = 'pruefung' then
      v_status := 'zur_freigabe';
    elsif t.series = 'WICH' and t.due_date is not null and t.due_date >= v_today and public.is_working_day(t.due_date) then
      v_status := 'in_arbeit';
    else
      v_status := 'wartet_auf_tag';
    end if;
    v_due := case when t.due_date is not null and v_status <> 'wartet_auf_tag'
                  then (t.due_date + time '18:00') at time zone 'Europe/Berlin' end;

    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context,
                                         choices, facts, due_at, first_due, broken, with_since, check_state)
    values (t.id, t.gf, coalesce(case when not public.has_role(t.assignee, 'management') then t.assignee end, v_it), auth.uid(), 'aufgabe', v_status, left(t.title, 200), '',
            coalesce(t.description, ''), '[]'::jsonb, '[]'::jsonb, v_due,
            case when v_due is not null then t.due_date end, t.series = 'BUG', now(),
            case when v_status = 'in_arbeit' and public.task_check_at(v_due, false) <= now() then 'entfaellt' end)
    returning id into v_q;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
    values (t.id, v_q, coalesce(case when not public.has_role(t.assignee, 'management') then t.assignee end, v_it), auth.uid(), 'aufgabe', t.status, 'übernommen als Aufgabe (' || v_status || ')');

    -- Niclas (26.12.): jeder erste Tag steht im Verlauf – auch der Tag, der aus dem alten Ticket übernommen wird
    if v_status = 'in_arbeit' then
      insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
      values (t.id, v_q, coalesce(case when not public.has_role(t.assignee, 'management') then t.assignee end, v_it), auth.uid(),
              'tag_zugesagt', null, to_char(v_due, 'YYYY-MM-DD"T"HH24:MI:SSOF'));
    end if;

    c_auf := c_auf + 1;
    if v_status = 'wartet_auf_tag' then c_wartet := c_wartet + 1; end if;
    if v_status = 'in_arbeit' then c_arbeit := c_arbeit + 1; end if;
    if v_status = 'zur_freigabe' then c_frei := c_frei + 1; end if;
    if t.series = 'BUG' then c_kaputt := c_kaputt + 1; end if;
  end loop;

  return jsonb_build_object(
    'tickets_vorher', v_before,
    'tickets_nachher', (select count(*) from public.it_tickets where deleted_at is null),
    'aufgaben_neu', c_auf, 'wartet_auf_tag', c_wartet, 'in_arbeit', c_arbeit, 'zur_freigabe', c_frei, 'davon_kaputt', c_kaputt);
end;
$$;
revoke all on function public.task_takeover() from public, anon, authenticated;
grant execute on function public.task_takeover() to service_role;
