-- =====================================================================
-- intern-wich-immobilien – WICH-3.2 Aufgaben (AUF-x) und Beteiligte
--
--  * Dritter Nummernkreis AUF-x: Aufgaben an sich selbst oder an Kolleg:innen (z. B. Niclas → Caleb),
--    mit verantwortlicher Person (assignee) und Frist (due_date).
--  * WICH-x (Entwicklung) dürfen nur Admin + Geschäftsführung anlegen – auch „für“ jemanden.
--  * Beteiligte auf jedem Ticket (WICH, IT, AUF): sehen alles, bekommen 🔔, kommentieren, hängen Dateien an.
--    Hinzufügen/entfernen: wer das Ticket angelegt hat, die verantwortliche Person und Admins.
--  * Status/Inhalt ändern: WICH/IT → Admins + verantwortliche Person; AUF → verantwortliche Person + wer sie angelegt hat.
--  * Aufgaben (AUF) sehen nur Beteiligte – Admins nicht automatisch (Datenschutz). Ausnahme zum Testen:
--    Aufgaben, an denen ein Testkonto beteiligt ist, sehen Admins („Ansicht als …“).
--  * 🔔: neue Aufgabe → verantwortliche Person (dringend auch per E-Mail), hinzugefügt → Person,
--    Status/Kommentar → alle Beteiligten.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0016.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------
alter table public.it_tickets drop constraint if exists it_tickets_series_check;
alter table public.it_tickets add constraint it_tickets_series_check check (series in ('WICH', 'IT', 'AUF'));
alter table public.it_tickets
  add column if not exists assignee uuid references public.profiles (id) on delete set null,
  add column if not exists due_date date;
create index if not exists it_tickets_assignee_idx on public.it_tickets (assignee, status);

-- Bestehende WICH-Tickets: verantwortlich = wer sie angelegt hat
update public.it_tickets set assignee = reporter where series = 'WICH' and assignee is null;

create table if not exists public.it_ticket_participants (
  ticket_id uuid not null references public.it_tickets (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  added_by  uuid references public.profiles (id) on delete set null,
  added_at  timestamptz not null default now(),
  primary key (ticket_id, user_id)
);
create index if not exists it_ticket_participants_user_idx on public.it_ticket_participants (user_id);
alter table public.it_ticket_participants enable row level security;
drop policy if exists it_ticket_participants_mfa on public.it_ticket_participants;
create policy it_ticket_participants_mfa on public.it_ticket_participants as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file',
  'assignee', 'due', 'participant_added', 'participant_removed'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added'));

-- ---------------------------------------------------------------------
-- 2. Rechte
-- ---------------------------------------------------------------------
create or replace function public.has_role(p_user uuid, p_role text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles ur join public.profiles pr on pr.id = ur.user_id
                  where ur.user_id = p_user and ur.role = p_role and pr.is_active);
$$;

create or replace function public.ticket_involved(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.it_tickets t where t.id = p_ticket and (t.reporter = p_user or t.assignee = p_user))
      or exists (select 1 from public.it_ticket_participants p where p.ticket_id = p_ticket and p.user_id = p_user);
$$;

-- Darf p_user das Ticket sehen?
create or replace function public.ticket_visible_to(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (   (t.series in ('WICH', 'IT') and public.has_role(p_user, 'admin'))
            or public.ticket_involved(t.id, p_user)
            -- Testen: Admins sehen Aufgaben, an denen ein Testkonto beteiligt ist
            or (public.has_role(p_user, 'admin') and exists (
                  select 1 from public.profiles pr
                   where pr.is_test and (pr.id in (t.reporter, t.assignee)
                         or pr.id in (select p.user_id from public.it_ticket_participants p where p.ticket_id = t.id)))))
  );
$$;

create or replace function public.can_view_ticket(p_ticket uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.jwt() ->> 'aal') = 'aal2' and public.ticket_visible_to(p_ticket, auth.uid());
$$;

-- Status/Inhalt ändern
create or replace function public.ticket_can_manage(p_ticket uuid, p_user uuid)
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

-- Beteiligte hinzufügen/entfernen: Ersteller:in, Verantwortliche:r, Admins
create or replace function public.ticket_can_add_people(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (t.reporter = p_user or t.assignee = p_user
            or (public.has_role(p_user, 'admin') and public.ticket_visible_to(t.id, p_user)))
  );
$$;

-- Für die Ticket-Seite: was darf die angezeigte Person? (Admins dürfen das für die „Ansicht als“-Person fragen)
create or replace function public.ticket_rights(p_ticket uuid, p_user uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v uuid := coalesce(p_user, auth.uid());
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or (v <> auth.uid() and not public.is_admin()) then
    return jsonb_build_object('manage', false, 'people', false);
  end if;
  return jsonb_build_object('manage', public.ticket_can_manage(p_ticket, v),
                            'people', public.ticket_can_add_people(p_ticket, v));
end;
$$;

drop policy if exists it_tickets_read on public.it_tickets;
create policy it_tickets_read on public.it_tickets for select to authenticated
  using (public.can_view_ticket(id));
drop policy if exists it_ticket_participants_read on public.it_ticket_participants;
create policy it_ticket_participants_read on public.it_ticket_participants for select to authenticated
  using (public.can_view_ticket(ticket_id));

-- ---------------------------------------------------------------------
-- 3. Benachrichtigungen
-- ---------------------------------------------------------------------
-- Alle Beteiligten (+ Admins bei IT-Tickets ohne verantwortliche Person)
create or replace function public.ticket_people(p_ticket uuid)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select t.reporter as u from public.it_tickets t where t.id = p_ticket
    union select t.assignee from public.it_tickets t where t.id = p_ticket
    union select p.user_id from public.it_ticket_participants p where p.ticket_id = p_ticket
    union select unnest(public.active_admin_ids()) from public.it_tickets t
           where t.id = p_ticket and t.series = 'IT' and t.assignee is null
  ) x where u is not null;
$$;
revoke execute on function public.ticket_people(uuid) from public, anon, authenticated;

-- E-Mails: dringende neue IT-Tickets (Admins) und dringende neue Aufgaben (verantwortliche Person)
create or replace function public.notifications_take_ticket_emails(p_ticket uuid)
returns table (email text, full_name text, kind text, title text)
language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not exists (
    select 1 from public.it_tickets t where t.id = p_ticket and t.created_by = auth.uid() and t.priority = 'dringend'
  ) then
    return;
  end if;
  return query
    with taken as (
      update public.notifications n set emailed_at = now()
       where n.ticket_id = p_ticket and n.kind in ('ticket_new', 'task_new') and n.emailed_at is null
      returning n.user_id, n.kind, n.title
    )
    select pr.email::text, pr.full_name::text, t.kind, t.title
      from taken t join public.profiles pr on pr.id = t.user_id
     where pr.is_active;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Funktionen zum Schreiben
-- ---------------------------------------------------------------------
create or replace function public.it_require_person(p_user uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_user is null or not exists (select 1 from public.profiles where id = p_user and is_active) then
    raise exception 'unknown person';
  end if;
end;
$$;

-- Beteiligte hinzufügen (intern, ohne Rechteprüfung)
create or replace function public.it_participants_add(p_ticket uuid, p_users uuid[], p_who uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid;
begin
  foreach u in array coalesce(p_users, '{}') loop
    perform public.it_require_person(u);
    if public.ticket_involved(p_ticket, u) then
      continue;
    end if;
    insert into public.it_ticket_participants (ticket_id, user_id, added_by) values (p_ticket, u, p_who);
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
    values (p_ticket, auth.uid(), nullif(p_who, auth.uid()), 'participant_added', u::text);
    perform public.notify_ticket(array[u], 'ticket_added', p_ticket, auth.uid());
  end loop;
end;
$$;
revoke execute on function public.it_participants_add(uuid, uuid[], uuid) from public, anon, authenticated;
revoke execute on function public.it_require_person(uuid) from public, anon, authenticated;

-- Neue Aufgabe AUF-x (alle; an sich selbst oder andere)
create or replace function public.it_task(
  p_title text, p_description text, p_priority text, p_due date, p_assignee uuid,
  p_participants uuid[] default '{}', p_as uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_for uuid := coalesce(p_assignee, v_who);
  v public.it_tickets;
begin
  perform public.it_require_person(v_for);
  insert into public.it_tickets (series, title, description, priority, due_date, reporter, assignee, created_by)
  values ('AUF', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), p_due, v_who, v_for, auth.uid())
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v_for::text);
  if v_for <> v_who then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  perform public.it_participants_add(v.id, p_participants, v_who);
  perform public.it_log('ticket_task', v.id, v_who);
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

-- Entwicklungs-Ticket WICH-x (nur Admin + Geschäftsführung), optional für jemanden + Beteiligte
drop function if exists public.it_create(text, text, text, text);
create or replace function public.it_create(
  p_title text, p_description text, p_priority text, p_status text,
  p_assignee uuid default null, p_due date default null, p_participants uuid[] default '{}')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.it_tickets;
  v_for uuid := coalesce(p_assignee, auth.uid());
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2'
     or not (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'management')) then
    raise exception 'not allowed';
  end if;
  perform public.it_require_person(v_for);
  insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, due_date, created_by, done_at)
  values ('WICH', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), coalesce(p_status, 'neu'),
          auth.uid(), v_for, p_due, auth.uid(), case when p_status = 'erledigt' then now() end)
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v.id, auth.uid(), 'created', v.status);
  if v_for <> auth.uid() then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  perform public.it_participants_add(v.id, p_participants, auth.uid());
  perform public.it_log('ticket_create', v.id, auth.uid());
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

-- Ändern: null = unverändert. p_clear_due = Frist entfernen.
drop function if exists public.it_update(uuid, text, text, text, text);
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

-- Kommentar: alle, die das Ticket sehen dürfen
create or replace function public.it_comment(p_ticket uuid, p_body text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  if not public.can_view_ticket(p_ticket) or not public.ticket_visible_to(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  insert into public.it_ticket_comments (ticket_id, author, acted_by, body)
  values (p_ticket, v_who, nullif(auth.uid(), v_who), trim(p_body));
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'comment', left(trim(p_body), 200));
  update public.it_tickets set updated_at = now() where id = p_ticket;
  perform public.notify_ticket(array_remove(public.ticket_people(p_ticket), v_who), 'ticket_comment', p_ticket, auth.uid());
  perform public.it_log('ticket_comment', p_ticket, v_who);
end;
$$;

-- Datei: wie Kommentar (die angezeigte Person muss das Ticket sehen dürfen)
create or replace function public.it_add_file(p_ticket uuid, p_path text, p_name text, p_mime text, p_size int, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  if not public.can_view_ticket(p_ticket) or not public.ticket_visible_to(p_ticket, v_who)
     or split_part(p_path, '/', 1) <> p_ticket::text or not public.ticket_file_name_ok(p_path)
     or not exists (select 1 from storage.objects o where o.bucket_id = 'ticket-files' and o.name = p_path) then
    raise exception 'not allowed';
  end if;
  insert into public.it_ticket_files (ticket_id, path, name, mime, size, uploaded_by, acted_by)
  values (p_ticket, p_path, left(coalesce(nullif(trim(p_name), ''), 'Datei'), 200), p_mime, p_size, v_who, nullif(auth.uid(), v_who));
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'file', left(p_name, 200));
end;
$$;

-- Beteiligte hinzufügen / entfernen
create or replace function public.it_add_people(p_ticket uuid, p_users uuid[], p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  if not public.can_view_ticket(p_ticket) or not public.ticket_can_add_people(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  perform public.it_participants_add(p_ticket, p_users, v_who);
  perform public.it_log('ticket_people', p_ticket, v_who);
end;
$$;

create or replace function public.it_remove_person(p_ticket uuid, p_user uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  -- Erlaubt: wer Beteiligte verwalten darf – oder man nimmt sich selbst heraus
  if not public.can_view_ticket(p_ticket)
     or not (public.ticket_can_add_people(p_ticket, v_who) or p_user = v_who) then
    raise exception 'not allowed';
  end if;
  delete from public.it_ticket_participants where ticket_id = p_ticket and user_id = p_user;
  if found then
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value)
    values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'participant_removed', p_user::text);
    perform public.it_log('ticket_people', p_ticket, v_who);
  end if;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'has_role(uuid, text)', 'ticket_involved(uuid, uuid)', 'ticket_visible_to(uuid, uuid)', 'can_view_ticket(uuid)',
    'ticket_can_manage(uuid, uuid)', 'ticket_can_add_people(uuid, uuid)', 'ticket_rights(uuid, uuid)',
    'notifications_take_ticket_emails(uuid)',
    'it_task(text, text, text, date, uuid, uuid[], uuid)',
    'it_create(text, text, text, text, uuid, date, uuid[])',
    'it_update(uuid, text, text, text, text, date, boolean, uuid, uuid)',
    'it_comment(uuid, text, uuid)', 'it_add_file(uuid, text, text, text, int, uuid)',
    'it_add_people(uuid, uuid[], uuid)', 'it_remove_person(uuid, uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
