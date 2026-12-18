-- =====================================================================
-- intern-wich-immobilien – WICH-7.3 Der Weg einer Aufgabe (KI-Team Marketing)
--
-- Konzept: „WICH-7.3 Der Weg einer Aufgabe – Konzept zur Freigabe“ (01.12.2026). Gebaut vor der Freigabe
-- durch Niclas (Entscheidung Caleb); seine offenen Fragen sind hier als Vorschlag umgesetzt und leicht änderbar:
--   Frage 2 Freigabe: wer beim Start eingetragen wird (App schlägt Niclas vor)      → Spalte route_approver
--   Frage 3 Verantwortlich ohne Auswahl: wer anlegt                                → ki_task_start
--   Frage 4 Paula darf höchstens 2-mal „nicht frei“ zurückgeben                     → ROUTE_MAX_RETURNS unten
--   Frage 5 Rückfragen an die verantwortliche Person                                 → ki_route_report
--   Frage 6 Vertretung bei Freigaben: Admins                                         → ki_route_can_approve
--
-- Eine Marketing-Aufgabe = ein AUF-Ticket mit diesen Zusatzfeldern:
--   team_task        Nummer im Aufgaben-Katalog (lib/ki-team/marketing.ts)
--   route_step       ki → pruefung → freigabe → umsetzen → erledigt
--   route_writer     KI-Assistent, der schreibt (z. B. theo); leer = ein Mensch liefert den Text (Aufgaben 4, 5)
--   route_checker    KI-Assistent, der prüft (paula)
--   route_approver   wer freigibt (Mensch). Verantwortlich = assignee (Rückfragen, Umsetzen).
--   route_details    Angaben aus dem Auftrag (jsonb), Antworten auf Rückfragen kommen dazu
--   route_waiting    angabe · wissen · zuordnung – der Weg wartet auf einen Menschen; route_question = was fehlt
--   route_returns    wie oft Paula „nicht frei“ gesagt hat (seit der letzten Freigabe-Runde)
--   route_first_pass beim ersten Mal ohne Änderungswunsch freigegeben (für die Erstfreigabe-Quote)
-- Ergebnisse stehen als Fassungen in it_ticket_versions (jede bleibt sichtbar, mit Paulas Urteil).
--
-- Nur das System schiebt den Weg weiter: die Funktionen unten. Ein KI-Assistent meldet sich mit einer der vier
-- Meldungen (fertig · angabe_fehlt · wissen_fehlt · nicht_meine) über ki_route_report – ab WICH-7.4 der
-- Ausführungsdienst (service_role), bis dahin zum Testen Admins (Knopf „Test: KI-Meldung“ auf der Ticket-Seite).
--
-- Status des Tickets folgt dem Weg: ki/pruefung/umsetzen = in_arbeit, freigabe = pruefung, wartet = wartet,
-- erledigt = erledigt. Von Hand lässt sich der Status solcher Tickets nicht ändern.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0048.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Spalten, Fassungen, neue Arten von Verlauf und Benachrichtigung
-- ---------------------------------------------------------------------
alter table public.it_tickets add column if not exists team_task int;
alter table public.it_tickets add column if not exists route_step text
  check (route_step in ('ki', 'pruefung', 'freigabe', 'umsetzen', 'erledigt'));
alter table public.it_tickets add column if not exists route_writer text check (route_writer ~ '^[a-z0-9_-]{1,40}$');
alter table public.it_tickets add column if not exists route_checker text check (route_checker ~ '^[a-z0-9_-]{1,40}$');
alter table public.it_tickets add column if not exists route_approver uuid references public.profiles (id) on delete set null;
alter table public.it_tickets add column if not exists route_details jsonb not null default '{}'::jsonb;
alter table public.it_tickets add column if not exists route_waiting text check (route_waiting in ('angabe', 'wissen', 'zuordnung'));
alter table public.it_tickets add column if not exists route_question text;
alter table public.it_tickets add column if not exists route_returns int not null default 0;
alter table public.it_tickets add column if not exists route_first_pass boolean;
alter table public.it_tickets add column if not exists route_approved_at timestamptz;
create index if not exists it_tickets_team_task_idx on public.it_tickets (team_task) where team_task is not null;
create index if not exists it_tickets_route_approver_idx on public.it_tickets (route_approver, route_step) where route_approver is not null;

create table if not exists public.it_ticket_versions (
  id            uuid primary key default gen_random_uuid(),
  ticket_id     uuid not null references public.it_tickets (id) on delete cascade,
  nr            int not null,
  body          text not null check (length(trim(body)) between 1 and 20000),
  author_agent  text check (author_agent ~ '^[a-z0-9_-]{1,40}$'), -- KI-Assistent, sonst Mensch
  author_user   uuid references public.profiles (id) on delete set null,
  request       text,                                            -- Änderungswunsch, auf den diese Fassung antwortet
  request_by    uuid references public.profiles (id) on delete set null,
  check_result  text check (check_result in ('frei', 'nicht_frei')),
  check_note    text,                                            -- Paulas Fundstelle / Begründung
  checked_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (ticket_id, nr)
);
alter table public.it_ticket_versions enable row level security;
drop policy if exists it_ticket_versions_read on public.it_ticket_versions;
create policy it_ticket_versions_read on public.it_ticket_versions for select to authenticated
  using (public.can_view_ticket(ticket_id));
grant select on public.it_ticket_versions to authenticated;
grant all on public.it_ticket_versions to service_role;

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file', 'assignee', 'due',
  'participant_added', 'participant_removed', 'subticket', 'reviewer', 'confidential',
  'deleted', 'restored', 'converted', 'solution', 'moved',
  'route_step', 'route_version', 'route_check', 'route_change', 'route_message', 'route_answer', 'route_approver'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge'));

-- ---------------------------------------------------------------------
-- 2. Status nur über den Weg
-- ---------------------------------------------------------------------
create or replace function public.it_tickets_route_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.route_step is not null and new.status is distinct from old.status
     and coalesce(current_setting('app.route', true), '') <> '1' then
    raise exception 'route status only via route';
  end if;
  return new;
end;
$$;
drop trigger if exists it_tickets_route_guard on public.it_tickets;
create trigger it_tickets_route_guard before update on public.it_tickets
  for each row execute function public.it_tickets_route_guard();

-- ---------------------------------------------------------------------
-- 3. Hilfen
-- ---------------------------------------------------------------------
-- Wer gerade dran ist und ob ein Mensch freigeben darf
create or replace function public.ki_route_can_approve(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.it_tickets t where t.id = p_ticket and t.route_approver = p_user)
      or public.has_role(p_user, 'admin');
$$;

-- Verantwortlich, Freigabe, wer angelegt hat, Admins – darf Rückfragen beantworten und umsetzen
create or replace function public.ki_route_can_act(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.it_tickets t
                  where t.id = p_ticket and p_user in (t.assignee, t.route_approver, t.reporter))
      or public.has_role(p_user, 'admin');
$$;

-- Schritt setzen: Status mitführen, Verlauf schreiben
create or replace function public.ki_route_move(p_ticket uuid, p_step text, p_actor uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.it_tickets;
  v_status text := case p_step when 'freigabe' then 'pruefung' when 'erledigt' then 'erledigt' else 'in_arbeit' end;
begin
  select * into o from public.it_tickets where id = p_ticket for update;
  perform set_config('app.route', '1', true);
  update public.it_tickets
     set route_step = p_step, status = v_status, route_waiting = null, route_question = null,
         done_at = case when v_status = 'erledigt' then coalesce(done_at, now()) else null end,
         updated_at = now()
   where id = p_ticket;
  perform set_config('app.route', '', true);
  if o.route_step is distinct from p_step then
    insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
    values (p_ticket, p_actor, 'route_step', o.route_step, p_step);
  end if;
end;
$$;

-- Warten auf einen Menschen
create or replace function public.ki_route_wait(p_ticket uuid, p_kind text, p_question text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('app.route', '1', true);
  update public.it_tickets
     set route_waiting = p_kind, route_question = left(p_question, 2000), status = 'wartet', updated_at = now()
   where id = p_ticket;
  perform set_config('app.route', '', true);
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Aufgabe starten („So starten“)
--    p_writer leer → ein Mensch liefert den Text (p_text), der Weg beginnt bei der Prüfung.
-- ---------------------------------------------------------------------
create or replace function public.ki_task_start(
  p_task int, p_title text, p_details jsonb, p_writer text, p_checker text, p_text text,
  p_assignee uuid, p_approver uuid, p_as uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_for uuid := coalesce(p_assignee, v_who);              -- Frage 3: ohne Auswahl verantwortlich, wer anlegt
  v public.it_tickets;
  v_step text;
begin
  if p_task is null or p_task < 1 or coalesce(trim(p_title), '') = '' or p_approver is null then
    raise exception 'missing fields';
  end if;
  if p_writer is null and coalesce(trim(p_text), '') = '' then
    raise exception 'missing fields';
  end if;
  perform public.it_require_person(v_for);
  perform public.it_require_person(p_approver);
  v_step := case when p_writer is not null then 'ki' when p_checker is not null then 'pruefung' else 'freigabe' end;

  insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by,
                                 team_task, route_step, route_writer, route_checker, route_approver, route_details, status)
  values ('AUF', left(trim(p_title), 200), '', 'normal', v_who, v_for, auth.uid(),
          p_task, v_step, p_writer, p_checker, p_approver, coalesce(p_details, '{}'::jsonb),
          case v_step when 'freigabe' then 'pruefung' else 'in_arbeit' end)
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v_for::text),
         (v.id, auth.uid(), nullif(v_who, auth.uid()), 'route_step', v_step);
  if p_writer is null then
    insert into public.it_ticket_versions (ticket_id, nr, body, author_user) values (v.id, 1, trim(p_text), v_who);
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v.id, auth.uid(), 'route_version', '1');
  end if;
  -- Freigabe sieht das Ticket auch, wenn es vertraulich würde, und bekommt Kommentare mit
  perform public.it_participants_add(v.id, array[p_approver], v_who);

  if v_for <> v_who then
    perform public.notify_ticket(array[v_for], 'task_new', v.id, auth.uid());
  end if;
  if v_step = 'freigabe' then
    perform public.notify_ticket(array[p_approver], 'route_approve', v.id, auth.uid());
  end if;
  perform public.it_log('ticket_task', v.id, v_who, jsonb_build_object('team_task', p_task));
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Meldung eines KI-Assistenten: fertig · angabe_fehlt · wissen_fehlt · nicht_meine
--    p_body = Ergebnis (bei „fertig“ vom Schreiber), p_result = frei / nicht_frei (bei „fertig“ von der Prüfung),
--    p_note = Fundstelle, Frage oder was fehlt.
-- ---------------------------------------------------------------------
create or replace function public.ki_route_report(
  p_ticket uuid, p_agent text, p_message text, p_body text default null, p_result text default null, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  ROUTE_MAX_RETURNS constant int := 2;  -- Frage 4
  v_me uuid := auth.uid();              -- null beim Ausführungsdienst (service_role)
  t public.it_tickets;
  v_holder text;
  v_nr int;
  v_sub uuid;
begin
  -- Ausführungsdienst (ohne Login) oder Admin zum Testen
  if v_me is not null and not ((auth.jwt() ->> 'aal') = 'aal2' and public.has_role(v_me, 'admin')) then
    raise exception 'not allowed';
  end if;
  select * into t from public.it_tickets where id = p_ticket and deleted_at is null for update;
  if t.id is null or t.route_step is null then
    raise exception 'not allowed';
  end if;
  v_holder := case t.route_step when 'ki' then t.route_writer when 'pruefung' then t.route_checker end;
  if v_holder is null or p_agent is distinct from v_holder or t.route_waiting is not null then
    raise exception 'not your turn';
  end if;
  if p_message not in ('fertig', 'angabe_fehlt', 'wissen_fehlt', 'nicht_meine') then
    raise exception 'unknown message';
  end if;
  insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
  values (p_ticket, v_me, 'route_message', p_agent, p_message || coalesce(': ' || left(p_note, 200), ''));
  -- Protokoll des KI-Assistenten (Seite KI-Team → Assistent): nur die Meldung, kein Inhalt
  insert into public.ai_agent_actions (agent, kind, person, ticket_id, detail)
  values (p_agent, 'ticket_updated', v_me, p_ticket, jsonb_build_object('message', p_message, 'step', t.route_step));

  if p_message = 'fertig' and t.route_step = 'ki' then
    if coalesce(trim(p_body), '') = '' then
      raise exception 'missing fields';
    end if;
    select coalesce(max(nr), 0) + 1 into v_nr from public.it_ticket_versions where ticket_id = p_ticket;
    insert into public.it_ticket_versions (ticket_id, nr, body, author_agent, request, request_by)
    select p_ticket, v_nr, trim(p_body), p_agent, pending.request, pending.request_by
      from (select (t.route_details ->> 'pending_request') as request,
                   nullif(t.route_details ->> 'pending_request_by', '')::uuid as request_by) pending;
    update public.it_tickets set route_details = route_details - 'pending_request' - 'pending_request_by' where id = p_ticket;
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (p_ticket, v_me, 'route_version', v_nr::text);
    if t.route_checker is not null then
      perform public.ki_route_move(p_ticket, 'pruefung', v_me);
    else
      perform public.ki_route_move(p_ticket, 'freigabe', v_me);
      perform public.notify_ticket(array[t.route_approver], 'route_approve', p_ticket, v_me);
    end if;

  elsif p_message = 'fertig' and t.route_step = 'pruefung' then
    if p_result not in ('frei', 'nicht_frei') then
      raise exception 'missing fields';
    end if;
    update public.it_ticket_versions
       set check_result = p_result, check_note = left(p_note, 4000), checked_at = now()
     where ticket_id = p_ticket and nr = (select max(nr) from public.it_ticket_versions where ticket_id = p_ticket);
    insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
    values (p_ticket, v_me, 'route_check', p_agent, p_result);
    if p_result = 'frei' then
      perform public.ki_route_move(p_ticket, 'freigabe', v_me);
      perform public.notify_ticket(array[t.route_approver], 'route_approve', p_ticket, v_me);
    elsif t.route_writer is not null and t.route_returns < ROUTE_MAX_RETURNS then
      update public.it_tickets
         set route_returns = route_returns + 1,
             route_details = route_details || jsonb_build_object('pending_request', 'Paula: ' || coalesce(p_note, 'nicht frei'))
       where id = p_ticket;
      perform public.ki_route_move(p_ticket, 'ki', v_me);
    else
      -- zu oft „nicht frei“ oder Text von einem Menschen: ein Mensch entscheidet (mit Paulas Urteil in der Fassung)
      perform public.ki_route_move(p_ticket, 'freigabe', v_me);
      perform public.notify_ticket(array[t.route_approver], 'route_approve', p_ticket, v_me);
    end if;

  elsif p_message = 'angabe_fehlt' then
    perform public.ki_route_wait(p_ticket, 'angabe', coalesce(p_note, ''));
    perform public.notify_ticket(array[t.assignee], 'route_question', p_ticket, v_me);   -- Frage 5

  elsif p_message = 'wissen_fehlt' then
    perform public.ki_route_wait(p_ticket, 'wissen', coalesce(p_note, ''));
    -- fachliche Frage als Unteraufgabe an die Freigabe (Niclas); technische Fragen stellt die IT später um
    insert into public.it_tickets (series, parent_id, title, description, priority, reporter, assignee, created_by)
    values ('AUF', p_ticket, left('Wissen fehlt: ' || coalesce(nullif(trim(p_note), ''), t.title), 200),
            coalesce(p_note, '') || E'\n\nGemeldet von ' || initcap(p_agent) || ' (KI) bei ' || t.key || '.',
            'normal', t.assignee, t.route_approver, null)
    returning id into v_sub;
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
    values (v_sub, v_me, 'created', t.route_approver::text);
    perform public.notify_ticket(array[t.route_approver], 'route_knowledge', v_sub, v_me);

  else -- nicht_meine
    perform public.ki_route_wait(p_ticket, 'zuordnung', coalesce(p_note, ''));
    perform public.notify_ticket(array[t.assignee], 'route_question', p_ticket, v_me);
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Menschen auf dem Weg
-- ---------------------------------------------------------------------
-- Rückfrage beantworten / „Antwort ist da, weiter“: Antwort zu den Angaben, KI-Assistent arbeitet weiter
create or replace function public.ki_route_answer(p_ticket uuid, p_answer text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
begin
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.route_waiting is null or not public.can_view_ticket(p_ticket) or not public.ki_route_can_act(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  -- Ohne schreibenden KI-Assistenten braucht es eine neue Fassung (ki_route_submit), keine Antwort
  if t.route_writer is null and t.route_step = 'ki' then
    raise exception 'not allowed';
  end if;
  update public.it_tickets
     set route_details = route_details || jsonb_build_object('answers',
           coalesce(route_details -> 'answers', '[]'::jsonb)
           || jsonb_build_array(jsonb_build_object('question', t.route_question, 'answer', left(coalesce(p_answer, ''), 4000), 'at', now())))
   where id = p_ticket;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'route_answer', t.route_waiting, left(coalesce(p_answer, ''), 200));
  perform public.ki_route_move(p_ticket, t.route_step, auth.uid());   -- Warten aufheben, Status zurück
end;
$$;

-- Text eines Menschen als neue Fassung (Aufgaben ohne schreibenden KI-Assistenten, z. B. nach Änderungswunsch)
create or replace function public.ki_route_submit(p_ticket uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
  v_nr int;
begin
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.route_step is null or t.route_writer is not null or t.route_step in ('umsetzen', 'erledigt')
     or coalesce(trim(p_text), '') = '' or not public.ki_route_can_act(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  select coalesce(max(nr), 0) + 1 into v_nr from public.it_ticket_versions where ticket_id = p_ticket;
  insert into public.it_ticket_versions (ticket_id, nr, body, author_user, request, request_by)
  values (p_ticket, v_nr, trim(p_text), v_who, t.route_details ->> 'pending_request',
          nullif(t.route_details ->> 'pending_request_by', '')::uuid);
  update public.it_tickets set route_details = route_details - 'pending_request' - 'pending_request_by', route_returns = 0
   where id = p_ticket;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'route_version', v_nr::text);
  if t.route_checker is not null then
    perform public.ki_route_move(p_ticket, 'pruefung', auth.uid());
  else
    perform public.ki_route_move(p_ticket, 'freigabe', auth.uid());
    perform public.notify_ticket(array[t.route_approver], 'route_approve', p_ticket, auth.uid());
  end if;
end;
$$;

-- Freigeben → die verantwortliche Person setzt um
create or replace function public.ki_route_approve(p_ticket uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
begin
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.route_step is distinct from 'freigabe' or t.route_waiting is not null or not public.ki_route_can_approve(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  update public.it_tickets
     set route_approved_at = now(),
         -- Erstfreigabe: keine Fassung ist auf einen Änderungswunsch eines Menschen entstanden
         route_first_pass = coalesce(route_first_pass, not exists (
           select 1 from public.it_ticket_versions v
            where v.ticket_id = p_ticket and v.request is not null and v.request_by is not null))
   where id = p_ticket;
  perform public.ki_route_move(p_ticket, 'umsetzen', auth.uid());
  perform public.notify_ticket(array[t.assignee], 'route_implement', p_ticket, auth.uid());
  perform public.it_log('route_approve', p_ticket, v_who);
end;
$$;

-- Ändern lassen → zurück an den schreibenden KI-Assistenten (oder an den Menschen, der den Text geliefert hat)
create or replace function public.ki_route_change(p_ticket uuid, p_request text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
begin
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.route_step is distinct from 'freigabe' or coalesce(trim(p_request), '') = ''
     or not public.ki_route_can_approve(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  update public.it_tickets
     set route_returns = 0,
         route_details = route_details || jsonb_build_object('pending_request', left(trim(p_request), 2000),
                                                             'pending_request_by', v_who::text)
   where id = p_ticket;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'route_change', left(trim(p_request), 200));
  perform public.ki_route_move(p_ticket, 'ki', auth.uid());
  if t.route_writer is null then
    -- Text kam von einem Menschen: die verantwortliche Person liefert eine neue Fassung (ki_route_submit)
    perform public.ki_route_wait(p_ticket, 'angabe', 'Änderungswunsch: ' || left(trim(p_request), 1900));
    perform public.notify_ticket(array[t.assignee], 'route_question', p_ticket, auth.uid());
  end if;
end;
$$;

-- Umgesetzt → erledigt
create or replace function public.ki_route_done(p_ticket uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
begin
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.route_step is distinct from 'umsetzen' or not public.ki_route_can_act(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  perform public.ki_route_move(p_ticket, 'erledigt', auth.uid());
  perform public.notify_ticket(array_remove(public.ticket_people(p_ticket), v_who), 'ticket_status', p_ticket, auth.uid());
end;
$$;

-- Freigabe an jemand anderen geben (Vertretung)
create or replace function public.ki_route_set_approver(p_ticket uuid, p_approver uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
begin
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.route_step is null or t.route_step = 'erledigt' or not public.ki_route_can_act(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  perform public.it_require_person(p_approver);
  update public.it_tickets set route_approver = p_approver, updated_at = now() where id = p_ticket;
  perform public.it_participants_add(p_ticket, array[p_approver], v_who);
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, old_value, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'route_approver', t.route_approver::text, p_approver::text);
  if t.route_step = 'freigabe' then
    perform public.notify_ticket(array[p_approver], 'route_approve', p_ticket, auth.uid());
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Erstfreigabe-Quote je Aufgabe (Ziel 80 % ab dem 30. Ticket)
-- ---------------------------------------------------------------------
create or replace function public.ki_route_stats()
returns table (team_task int, approved int, first_pass int, open int)
language sql stable security definer set search_path = ''
as $$
  select t.team_task,
         count(*) filter (where t.route_approved_at is not null)::int,
         count(*) filter (where t.route_first_pass)::int,
         count(*) filter (where t.route_step <> 'erledigt')::int
    from public.it_tickets t
   where t.team_task is not null and t.deleted_at is null and t.parent_id is null
   group by t.team_task;
$$;

-- ---------------------------------------------------------------------
-- 8. Rechte
-- ---------------------------------------------------------------------
revoke all on function public.it_tickets_route_guard() from public, anon, authenticated;
revoke all on function public.ki_route_move(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.ki_route_wait(uuid, text, text) from public, anon, authenticated;
revoke all on function public.ki_route_can_approve(uuid, uuid) from public, anon;
revoke all on function public.ki_route_can_act(uuid, uuid) from public, anon;
revoke all on function public.ki_task_start(int, text, jsonb, text, text, text, uuid, uuid, uuid) from public, anon;
revoke all on function public.ki_route_report(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.ki_route_answer(uuid, text, uuid) from public, anon;
revoke all on function public.ki_route_submit(uuid, text, uuid) from public, anon;
revoke all on function public.ki_route_approve(uuid, uuid) from public, anon;
revoke all on function public.ki_route_change(uuid, text, uuid) from public, anon;
revoke all on function public.ki_route_done(uuid, uuid) from public, anon;
revoke all on function public.ki_route_set_approver(uuid, uuid, uuid) from public, anon;
revoke all on function public.ki_route_stats() from public, anon;

grant execute on function public.ki_route_can_approve(uuid, uuid) to authenticated, service_role;
grant execute on function public.ki_route_can_act(uuid, uuid) to authenticated, service_role;
grant execute on function public.ki_task_start(int, text, jsonb, text, text, text, uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.ki_route_report(uuid, text, text, text, text, text) to authenticated, service_role;
grant execute on function public.ki_route_answer(uuid, text, uuid) to authenticated, service_role;
grant execute on function public.ki_route_submit(uuid, text, uuid) to authenticated, service_role;
grant execute on function public.ki_route_approve(uuid, uuid) to authenticated, service_role;
grant execute on function public.ki_route_change(uuid, text, uuid) to authenticated, service_role;
grant execute on function public.ki_route_done(uuid, uuid) to authenticated, service_role;
grant execute on function public.ki_route_set_approver(uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.ki_route_stats() to authenticated, service_role;
grant execute on function public.ki_route_move(uuid, text, uuid) to service_role;
grant execute on function public.ki_route_wait(uuid, text, text) to service_role;
