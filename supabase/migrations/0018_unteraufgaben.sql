-- =====================================================================
-- intern-wich-immobilien – WICH-3.2 Unteraufgaben (wie Jira)
--
--  * Jedes Ticket (WICH, IT, AUF) kann Unteraufgaben haben – nur eine Ebene.
--    Unteraufgaben bekommen eine eigene Nummer im selben Kreis (Unteraufgabe von WICH-5 → z. B. WICH-8).
--  * Sichtbar für alle, die das Haupt-Ticket sehen. Anlegen darf, wer das Haupt-Ticket ändern darf.
--    Jede Unteraufgabe kann eine eigene verantwortliche Person haben; ändern darf sie diese Person
--    und wer das Haupt-Ticket ändern darf.
--  * Regel: Ein Ticket kann erst „Erledigt“ werden, wenn alle Unteraufgaben erledigt sind.
--    Wird eine Unteraufgabe wieder geöffnet, geht das Haupt-Ticket automatisch zurück auf „In Arbeit“.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0017.
-- =====================================================================

alter table public.it_tickets add column if not exists parent_id uuid references public.it_tickets (id) on delete restrict;
create index if not exists it_tickets_parent_idx on public.it_tickets (parent_id);

-- Nur eine Ebene, gleicher Nummernkreis
create or replace function public.it_tickets_parent_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  p public.it_tickets;
begin
  if new.parent_id is null then
    return new;
  end if;
  select * into p from public.it_tickets where id = new.parent_id;
  if p.id is null or p.parent_id is not null or p.series <> new.series or p.id = new.id then
    raise exception 'invalid parent';
  end if;
  if exists (select 1 from public.it_tickets c where c.parent_id = new.id) then
    raise exception 'invalid parent';
  end if;
  return new;
end;
$$;
drop trigger if exists it_tickets_parent_check on public.it_tickets;
create trigger it_tickets_parent_check before insert or update of parent_id on public.it_tickets
  for each row execute function public.it_tickets_parent_check();

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file',
  'assignee', 'due', 'participant_added', 'participant_removed', 'subticket'));

-- ---------------------------------------------------------------------
-- Rechte: Unteraufgaben erben vom Haupt-Ticket
-- ---------------------------------------------------------------------
-- (bisherige Regel, nur für das Ticket selbst)
create or replace function public.ticket_visible_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (   (t.series in ('WICH', 'IT') and public.has_role(p_user, 'admin'))
            or public.ticket_involved(t.id, p_user)
            or (public.has_role(p_user, 'admin') and exists (
                  select 1 from public.profiles pr
                   where pr.is_test and (pr.id in (t.reporter, t.assignee)
                         or pr.id in (select p.user_id from public.it_ticket_participants p where p.ticket_id = t.id)))))
  );
$$;

create or replace function public.ticket_visible_to(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.ticket_visible_direct(p_ticket, p_user)
      or exists (select 1 from public.it_tickets t
                  where t.id = p_ticket and t.parent_id is not null
                    and public.ticket_visible_direct(t.parent_id, p_user));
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
            or (t.series = 'AUF' and t.reporter = p_user))
  );
$$;

create or replace function public.ticket_can_manage(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.ticket_can_manage_direct(p_ticket, p_user)
      or exists (select 1 from public.it_tickets t
                  where t.id = p_ticket and t.parent_id is not null
                    and public.ticket_can_manage_direct(t.parent_id, p_user));
$$;

-- ---------------------------------------------------------------------
-- Unteraufgabe anlegen
-- ---------------------------------------------------------------------
create or replace function public.it_subticket(
  p_parent uuid, p_title text, p_description text, p_priority text, p_due date, p_assignee uuid, p_as uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  p public.it_tickets;
  v public.it_tickets;
  v_for uuid;
begin
  select * into p from public.it_tickets where id = p_parent;
  if p.id is null or not public.can_view_ticket(p_parent) or not public.ticket_can_manage(p_parent, v_who) then
    raise exception 'not allowed';
  end if;
  if p.parent_id is not null then
    raise exception 'invalid parent';
  end if;
  -- verantwortlich: gewählt, sonst (außer bei IT) wer sie anlegt
  v_for := coalesce(p_assignee, case when p.series <> 'IT' then v_who end);
  if v_for is not null then
    perform public.it_require_person(v_for);
  end if;
  insert into public.it_tickets (series, parent_id, title, description, priority, due_date, reporter, assignee, created_by)
  values (p.series, p.id, trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), p_due, v_who, v_for, auth.uid())
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', p.key),
         (p.id, auth.uid(), nullif(v_who, auth.uid()), 'subticket', v.key);
  -- Haupt-Ticket war erledigt → wieder „In Arbeit“
  if p.status = 'erledigt' then
    update public.it_tickets set status = 'in_arbeit', done_at = null, updated_at = now() where id = p.id;
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
    values (p.id, auth.uid(), nullif(v_who, auth.uid()), 'status', 'erledigt', 'in_arbeit');
  end if;
  if v_for is not null and v_for <> v_who then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  perform public.it_log('ticket_sub', v.id, v_who, jsonb_build_object('parent', p.key));
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

-- ---------------------------------------------------------------------
-- Ändern: + Regel „erst erledigt, wenn alle Unteraufgaben erledigt“
-- ---------------------------------------------------------------------
create or replace function public.it_update(
  p_ticket uuid, p_status text default null, p_priority text default null,
  p_title text default null, p_description text default null,
  p_due date default null, p_clear_due boolean default false, p_assignee uuid default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  o public.it_tickets;
  n public.it_tickets;
begin
  select * into o from public.it_tickets where id = p_ticket for update;
  if o.id is null or not public.can_view_ticket(p_ticket) or not public.ticket_can_manage(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  if p_status = 'erledigt' and o.status <> 'erledigt'
     and exists (select 1 from public.it_tickets c where c.parent_id = p_ticket and c.status <> 'erledigt') then
    raise exception 'open subtickets';
  end if;
  if p_assignee is not null then
    perform public.it_require_person(p_assignee);
  end if;
  update public.it_tickets set
    status      = coalesce(p_status, status),
    priority    = coalesce(p_priority, priority),
    title       = coalesce(nullif(trim(p_title), ''), title),
    description = coalesce(p_description, description),
    due_date    = case when p_clear_due then null else coalesce(p_due, due_date) end,
    assignee    = coalesce(p_assignee, assignee),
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
                 ('assignee', o.assignee::text, n.assignee::text)) x(kind, o, n)
   where x.n is not null and x.o is distinct from x.n;

  -- Unteraufgabe wieder geöffnet, Haupt-Ticket war erledigt → Haupt-Ticket „In Arbeit“
  if n.parent_id is not null and o.status = 'erledigt' and n.status <> 'erledigt'
     and exists (select 1 from public.it_tickets p where p.id = n.parent_id and p.status = 'erledigt') then
    update public.it_tickets set status = 'in_arbeit', done_at = null, updated_at = now() where id = n.parent_id;
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
    values (n.parent_id, auth.uid(), nullif(v_who, auth.uid()), 'status', 'erledigt', 'in_arbeit');
  end if;

  if o.assignee is distinct from n.assignee and n.assignee is not null then
    perform public.notify_ticket(array[n.assignee], 'task_new', p_ticket, auth.uid());
  end if;
  if o.status is distinct from n.status then
    perform public.notify_ticket(public.ticket_people(p_ticket), 'ticket_status', p_ticket, auth.uid());
    perform public.it_log('ticket_status', p_ticket, v_who, jsonb_build_object('from', o.status, 'to', n.status));
  elsif row(o.priority, o.title, o.description, o.due_date, o.assignee) is distinct from row(n.priority, n.title, n.description, n.due_date, n.assignee) then
    perform public.it_log('ticket_edit', p_ticket, v_who);
  end if;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'ticket_visible_direct(uuid, uuid)', 'ticket_visible_to(uuid, uuid)',
    'ticket_can_manage_direct(uuid, uuid)', 'ticket_can_manage(uuid, uuid)',
    'it_subticket(uuid, text, text, text, date, uuid, uuid)',
    'it_update(uuid, text, text, text, text, date, boolean, uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
