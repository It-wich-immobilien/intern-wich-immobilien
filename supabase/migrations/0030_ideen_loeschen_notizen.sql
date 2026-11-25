-- =====================================================================
-- intern-wich-immobilien – Ideen (IDEE-x), Tickets löschen (Admins), Meine Notizen
--
--  * Ideen (Entscheidung Caleb mit Niclas, 20.11.2026): eigener Nummernkreis IDEE-x im Ticketsystem.
--    Anlegen nur Admins + Geschäftsführung. Ersteller:in, für wen, Beteiligte – keine Prüfer:in,
--    keine Unteraufgaben. Ablauf: Neu → In Diskussion ⇄ Zurück an Ersteller:in (mit Begründung)
--    → Angenommen / Abgelehnt – das entscheidet nur die Ersteller:in.
--    Technisch: dieselben Status wie Tickets (neu / in_arbeit / wartet / erledigt) + idea_outcome
--    (angenommen / abgelehnt), damit alle Zählungen „offen/erledigt“ weiter stimmen.
--    Angenommene Idee → „Als Ticket anlegen“: neues WICH-Ticket mit Beschreibung, Beteiligten und
--    der ganzen Diskussion (Kommentare); Ersteller:in der Idee wird Prüfer:in.
--  * Löschen (Entscheidung Caleb): nur Admins, „weich“ – das Ticket verschwindet aus allen Listen,
--    bleibt in der Datenbank und kann unter Admin wiederhergestellt werden. Unteraufgaben gehen mit.
--  * Meine Notizen: eigene kurze Notizen, nur für die Person selbst sichtbar; optional „erinnere mich
--    am …“ → Benachrichtigung (Glocke). Zugestellt wird beim nächsten Seitenaufruf der Person
--    (notes_deliver_due); mit Cloudflare später zusätzlich per geplanter Aufgabe (notes_deliver_all).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0029.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Spalten und Regeln
-- ---------------------------------------------------------------------
alter table public.it_tickets drop constraint if exists it_tickets_series_check;
alter table public.it_tickets add constraint it_tickets_series_check check (series in ('WICH', 'IT', 'AUF', 'IDEE'));

alter table public.it_tickets add column if not exists idea_outcome text check (idea_outcome in ('angenommen', 'abgelehnt'));
alter table public.it_tickets add column if not exists from_idea uuid references public.it_tickets (id) on delete set null;
alter table public.it_tickets add column if not exists deleted_at timestamptz;
alter table public.it_tickets add column if not exists deleted_by uuid references public.profiles (id) on delete set null;
create index if not exists it_tickets_deleted_idx on public.it_tickets (deleted_at) where deleted_at is not null;
create index if not exists it_tickets_from_idea_idx on public.it_tickets (from_idea) where from_idea is not null;

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file', 'assignee', 'due',
  'participant_added', 'participant_removed', 'subticket', 'reviewer', 'confidential',
  'deleted', 'restored', 'converted'));

alter table public.notifications add column if not exists note_id uuid;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review',
  'ticket_returned', 'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder'));

-- Ideen: keine Prüfer:in, keine Unteraufgaben; Status nur über it_idea_status
create or replace function public.it_tickets_idea_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.series = 'IDEE' then
    new.reviewer := null;
    if new.parent_id is not null then
      raise exception 'invalid parent';
    end if;
    if tg_op = 'UPDATE' and new.status is distinct from old.status
       and coalesce(current_setting('app.idea_status', true), '') <> '1' then
      raise exception 'idea status only via it_idea_status';
    end if;
  else
    new.idea_outcome := null;
  end if;
  if new.parent_id is not null and exists (select 1 from public.it_tickets p where p.id = new.parent_id and p.series = 'IDEE') then
    raise exception 'invalid parent';
  end if;
  return new;
end;
$$;
drop trigger if exists it_tickets_idea_guard on public.it_tickets;
create trigger it_tickets_idea_guard before insert or update on public.it_tickets
  for each row execute function public.it_tickets_idea_guard();

-- Sichtbarkeit: gelöschte Tickets sieht niemand mehr (Admins über admin_deleted_tickets)
create or replace function public.ticket_visible_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles pr where pr.id = p_user and pr.is_active)
     and exists (
       select 1 from public.it_tickets t
        where t.id = p_ticket
          and t.deleted_at is null
          and (   not public.ticket_is_confidential(t.id)
               or public.ticket_involved(t.id, p_user)
               or (t.parent_id is not null and public.ticket_involved(t.parent_id, p_user))
               or (t.series = 'IT' and public.has_role(p_user, 'admin'))));
$$;

-- Ändern: bei Ideen auch Ersteller:in und Admins
create or replace function public.ticket_can_manage_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (   (t.series in ('WICH', 'IT', 'IDEE') and public.has_role(p_user, 'admin'))
            or t.assignee = p_user
            or t.reviewer = p_user
            or (t.series in ('AUF', 'IDEE') and t.reporter = p_user))
  );
$$;

-- ---------------------------------------------------------------------
-- 2. Ideen
-- ---------------------------------------------------------------------
create or replace function public.it_idea(
  p_title text, p_description text, p_assignee uuid, p_participants uuid[] default '{}', p_confidential boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
  v_id uuid;
  v_key text;
  u uuid;
begin
  if not (public.has_role(v_me, 'admin') or public.has_role(v_me, 'management')) then
    raise exception 'not allowed';
  end if;
  if p_assignee is not null then
    perform public.it_require_person(p_assignee);
  end if;
  insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, created_by, confidential)
  values ('IDEE', trim(p_title), coalesce(p_description, ''), 'normal', 'neu', v_me, p_assignee, v_me, coalesce(p_confidential, false))
  returning id, key into v_id, v_key;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v_id, v_me, 'created', 'neu');
  foreach u in array coalesce(p_participants, '{}') loop
    if u is distinct from v_me and u is distinct from p_assignee
       and exists (select 1 from public.profiles where id = u and is_active) then
      insert into public.it_ticket_participants (ticket_id, user_id, added_by) values (v_id, u, v_me) on conflict do nothing;
    end if;
  end loop;
  perform public.notify_ticket(array_remove(public.ticket_people(v_id), v_me), 'idea_new', v_id, v_me);
  perform public.it_log('idea_create', v_id, v_me);
  return jsonb_build_object('id', v_id, 'key', v_key);
end;
$$;

-- p_status: neu | diskussion | zurueck | angenommen | abgelehnt
create or replace function public.it_idea_status(p_idea uuid, p_status text, p_comment text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
  o public.it_tickets;
  v_status text;
  v_outcome text;
  v_old text;
begin
  select * into o from public.it_tickets where id = p_idea for update;
  if o.id is null or o.series <> 'IDEE' or not public.can_view_ticket(p_idea) or not public.ticket_can_manage(p_idea, v_me) then
    raise exception 'not allowed';
  end if;
  v_status := case p_status when 'neu' then 'neu' when 'diskussion' then 'in_arbeit' when 'zurueck' then 'wartet'
                            when 'angenommen' then 'erledigt' when 'abgelehnt' then 'erledigt' end;
  if v_status is null then
    raise exception 'invalid status';
  end if;
  v_outcome := case when p_status in ('angenommen', 'abgelehnt') then p_status end;
  -- annehmen, ablehnen und wieder öffnen entscheidet nur die Ersteller:in
  if (v_outcome is not null or o.status = 'erledigt') and o.reporter is distinct from v_me then
    raise exception 'creator decides';
  end if;
  -- zurück an die Ersteller:in nur mit Begründung
  if p_status = 'zurueck' and coalesce(trim(p_comment), '') = '' then
    raise exception 'reason required';
  end if;
  v_old := case when o.status = 'erledigt' then coalesce(o.idea_outcome, 'erledigt')
                when o.status = 'in_arbeit' then 'diskussion' when o.status = 'wartet' then 'zurueck' else o.status end;
  if v_old = p_status then
    return;
  end if;

  perform set_config('app.idea_status', '1', true);
  update public.it_tickets
     set status = v_status, idea_outcome = v_outcome,
         done_at = case when v_status = 'erledigt' then now() end, updated_at = now()
   where id = p_idea;
  perform set_config('app.idea_status', '', true);

  insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value) values (p_idea, v_me, 'status', v_old, p_status);
  if coalesce(trim(p_comment), '') <> '' then
    insert into public.it_ticket_comments (ticket_id, author, body) values (p_idea, v_me, trim(p_comment));
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (p_idea, v_me, 'comment', left(trim(p_comment), 200));
  end if;

  if p_status = 'zurueck' then
    perform public.notify_ticket(array[o.reporter], 'idea_returned', p_idea, v_me);
  elsif v_outcome is not null then
    perform public.notify_ticket(public.ticket_people(p_idea), 'idea_decided', p_idea, v_me);
  else
    perform public.notify_ticket(public.ticket_people(p_idea), 'ticket_status', p_idea, v_me);
  end if;
  perform public.it_log('ticket_status', p_idea, v_me, jsonb_build_object('from', v_old, 'to', p_status));
end;
$$;

-- Angenommene Idee → WICH-Ticket (mit Beteiligten und der ganzen Diskussion)
create or replace function public.it_idea_to_ticket(p_idea uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
  i public.it_tickets;
  v_id uuid;
  v_key text;
begin
  select * into i from public.it_tickets where id = p_idea;
  if i.id is null or i.series <> 'IDEE' or not public.can_view_ticket(p_idea)
     or not (i.reporter = v_me or public.has_role(v_me, 'admin')) then
    raise exception 'not allowed';
  end if;
  if i.idea_outcome is distinct from 'angenommen' then
    raise exception 'idea not accepted';
  end if;
  select id, key into v_id, v_key from public.it_tickets where from_idea = p_idea and deleted_at is null limit 1;
  if v_id is not null then
    return jsonb_build_object('id', v_id, 'key', v_key);
  end if;

  insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, reviewer, created_by, confidential, from_idea)
  values ('WICH', i.title, i.description || E'\n\nAus ' || i.key || ' (angenommen).', 'normal', 'neu', v_me, i.assignee,
          case when i.reporter is distinct from i.assignee then i.reporter end, v_me, i.confidential, p_idea)
  returning id, key into v_id, v_key;

  insert into public.it_ticket_participants (ticket_id, user_id, added_by)
  select v_id, p.user_id, v_me from public.it_ticket_participants p where p.ticket_id = p_idea
  on conflict do nothing;
  insert into public.it_ticket_comments (ticket_id, author, acted_by, body, created_at)
  select v_id, c.author, c.acted_by, c.body, c.created_at from public.it_ticket_comments c where c.ticket_id = p_idea;

  insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v_id, v_me, 'created', 'neu');
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (p_idea, v_me, 'converted', v_key);
  if i.assignee is not null then
    perform public.notify_ticket(array[i.assignee], 'task_new', v_id, v_me);
  end if;
  perform public.it_log('ticket_create', v_id, v_me, jsonb_build_object('from_idea', i.key));
  return jsonb_build_object('id', v_id, 'key', v_key);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Löschen (nur Admins, wiederherstellbar)
-- ---------------------------------------------------------------------
create or replace function public.it_delete(p_ticket uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
begin
  if not public.has_role(v_me, 'admin') or not public.can_view_ticket(p_ticket) then
    raise exception 'not allowed';
  end if;
  perform public.it_log('ticket_delete', p_ticket, v_me);
  update public.it_tickets set deleted_at = now(), deleted_by = v_me
   where (id = p_ticket or parent_id = p_ticket) and deleted_at is null;
  insert into public.it_ticket_events (ticket_id, actor, kind) values (p_ticket, v_me, 'deleted');
  -- offene Benachrichtigungen zum Ticket als gelesen markieren
  update public.notifications set read_at = coalesce(read_at, now())
   where ticket_id in (select id from public.it_tickets where id = p_ticket or parent_id = p_ticket);
end;
$$;

create or replace function public.it_restore(p_ticket uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
  v_at timestamptz;
begin
  if not public.has_role(v_me, 'admin') then
    raise exception 'not allowed';
  end if;
  select deleted_at into v_at from public.it_tickets where id = p_ticket;
  if v_at is null then
    return;
  end if;
  -- das Ticket und die Unteraufgaben, die mit ihm gelöscht wurden
  update public.it_tickets set deleted_at = null, deleted_by = null
   where id = p_ticket or (parent_id = p_ticket and deleted_at = v_at);
  insert into public.it_ticket_events (ticket_id, actor, kind) values (p_ticket, v_me, 'restored');
  perform public.it_log('ticket_restore', p_ticket, v_me);
end;
$$;

create or replace function public.admin_deleted_tickets()
returns table (id uuid, key text, title text, series text, deleted_at timestamptz, deleted_by_name text, confidential boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select t.id, t.key, case when t.confidential then null else t.title end, t.series, t.deleted_at,
           (select coalesce(pr.full_name, pr.email) from public.profiles pr where pr.id = t.deleted_by), t.confidential
      from public.it_tickets t
     where t.deleted_at is not null and t.parent_id is null
     order by t.deleted_at desc
     limit 200;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Meine Notizen
-- ---------------------------------------------------------------------
create table if not exists public.user_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text not null check (length(trim(body)) between 1 and 2000),
  remind_at   timestamptz,
  reminded_at timestamptz,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists user_notes_user_idx on public.user_notes (user_id, done_at, created_at desc);
create index if not exists user_notes_due_idx on public.user_notes (remind_at) where reminded_at is null and done_at is null;

alter table public.user_notes enable row level security;
drop policy if exists user_notes_own on public.user_notes;
create policy user_notes_own on public.user_notes for all to authenticated
  using (user_id = auth.uid() and (select auth.jwt() ->> 'aal') = 'aal2')
  with check (user_id = auth.uid() and (select auth.jwt() ->> 'aal') = 'aal2');
grant select, insert, update, delete on public.user_notes to authenticated;

-- fällige Erinnerungen der angemeldeten Person als Benachrichtigung zustellen (bei jedem Seitenaufruf)
create or replace function public.notes_deliver_due()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    return 0;
  end if;
  with due as (
    update public.user_notes set reminded_at = now()
     where user_id = auth.uid() and remind_at <= now() and reminded_at is null and done_at is null
    returning id, user_id, body
  )
  insert into public.notifications (user_id, kind, title, note_id)
  select user_id, 'note_reminder', left(body, 150), id from due;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.notes_deliver_due() from public, anon;
grant execute on function public.notes_deliver_due() to authenticated;

-- für eine geplante Aufgabe (Cloudflare, später): alle fälligen Erinnerungen, nur mit Secret Key
create or replace function public.notes_deliver_all()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  with due as (
    update public.user_notes nt set reminded_at = now()
      from public.profiles pr
     where pr.id = nt.user_id and pr.is_active and not pr.is_placeholder
       and nt.remind_at <= now() and nt.reminded_at is null and nt.done_at is null
    returning nt.id, nt.user_id, nt.body
  )
  insert into public.notifications (user_id, kind, title, note_id)
  select user_id, 'note_reminder', left(body, 150), id from due;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.notes_deliver_all() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.notes_deliver_all() to service_role;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. Rechte für die neuen Funktionen
-- ---------------------------------------------------------------------
revoke all on function public.it_idea(text, text, uuid, uuid[], boolean) from public, anon;
revoke all on function public.it_idea_status(uuid, text, text) from public, anon;
revoke all on function public.it_idea_to_ticket(uuid) from public, anon;
revoke all on function public.it_delete(uuid) from public, anon;
revoke all on function public.it_restore(uuid) from public, anon;
revoke all on function public.admin_deleted_tickets() from public, anon;
grant execute on function public.it_idea(text, text, uuid, uuid[], boolean) to authenticated;
grant execute on function public.it_idea_status(uuid, text, text) to authenticated;
grant execute on function public.it_idea_to_ticket(uuid) to authenticated;
grant execute on function public.it_delete(uuid) to authenticated;
grant execute on function public.it_restore(uuid) to authenticated;
grant execute on function public.admin_deleted_tickets() to authenticated;
