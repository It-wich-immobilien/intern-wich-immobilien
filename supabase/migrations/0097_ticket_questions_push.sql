-- =====================================================================
-- intern-wich-immobilien – WICH-26.1 (first part, test Thu 17.12.2026):
-- questions on a ticket between management (Geschäftsführung) and IT & KI, answered with one tap,
-- plus notifications to the phone (Web Push).
--
--  * Every question belongs to a ticket (Caleb 15.12.2026). Old tickets stay untouched.
--  * Table design follows the management's build package (Fassung 5.2, 1-speichern.sql):
--    question with short text, suggestion and answers to tap; history that is only ever added to
--    (ticket_history); devices and messages for the phone. The same tables are used later by the
--    Python version (WICH-14) – built only once.
--  * Who is on it is always calculated, never set by hand (rule Z1):
--      open → the person asked · follow-up question open → the person who asked · answered → the person who asked
--  * Answers (rules A1–A3, A8, A9): "Ja" is one tap; "Ja, mit Zusatz", "Nein" and "Rückfrage" need a text;
--    a choice must be one of the offered answers. Without an answer nothing happens (a suggestion never
--    counts by itself). "Antwort ändern" works any time; the earlier answer stays in the history with its date.
--  * Only people with the role admin or management can ask or be asked (for now only management and IT & KI).
--  * Phone: the browser registers a device (push_devices); every new question/answer writes a message
--    (push_messages). Sending happens in the web server (Web Push needs encryption) with the secret key.
--
-- Run:  npx supabase db push --remote   (main folder)
-- Needs 0001–0096.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.ticket_questions (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       uuid not null references public.it_tickets (id) on delete cascade,
  asked_by        uuid not null references public.profiles (id) on delete cascade,   -- who asks
  asked_to        uuid not null references public.profiles (id) on delete cascade,   -- who answers
  acted_by        uuid references public.profiles (id) on delete set null,          -- who really did it ("Ansicht als …")
  title           text not null check (length(trim(title)) between 1 and 200),      -- Überschrift (what is to be decided)
  short_text      text not null default '' check (length(short_text) <= 2000),     -- Kurztext: why, in one or two sentences
  more_context    text not null default '' check (length(more_context) <= 10000),  -- hinter „Mehr Kontext ansehen“
  suggestion      text check (suggestion is null or length(trim(suggestion)) between 1 and 1000),  -- Vorschlag (shown first)
  choices         jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) <= 3),
  status          text not null default 'offen' check (status in ('offen', 'rueckfrage', 'beantwortet', 'erledigt')),
  answer_kind     text check (answer_kind in ('ja', 'ja_zusatz', 'nein', 'auswahl')),
  answer_text     text,
  answered_at     timestamptz,
  followup_text   text,                 -- open follow-up question of the person asked
  followup_at     timestamptz,
  with_since      timestamptz not null default now(),   -- liegt_seit: since when it is with the current side
  reminded        boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (asked_by <> asked_to)
);
create index if not exists ticket_questions_ticket_idx on public.ticket_questions (ticket_id, created_at);
create index if not exists ticket_questions_to_idx on public.ticket_questions (asked_to, status);
create index if not exists ticket_questions_by_idx on public.ticket_questions (asked_by, status);

-- everything that happens; only ever added to, never changed or deleted (build package: verlauf)
create table if not exists public.ticket_history (
  id          bigserial primary key,
  ticket_id   uuid not null references public.it_tickets (id) on delete cascade,
  question_id uuid references public.ticket_questions (id) on delete cascade,
  at          timestamptz not null default now(),
  who         uuid references public.profiles (id) on delete set null,
  acted_by    uuid references public.profiles (id) on delete set null,
  what        text not null check (what in ('frage', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite')),
  old_value   text,
  new_value   text,
  reason      text
);
create index if not exists ticket_history_idx on public.ticket_history (ticket_id, at);

-- phones/browsers that get notifications (build package: geraet)
create table if not exists public.push_devices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique check (endpoint like 'https://%'),
  p256dh      text not null,
  auth        text not null,
  label       text,                      -- e.g. "iPhone", only for display
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz,
  failures    int not null default 0
);
create index if not exists push_devices_user_idx on public.push_devices (user_id);

-- messages to the phone (build package: meldung)
create table if not exists public.push_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  ticket_id   uuid references public.it_tickets (id) on delete cascade,
  question_id uuid references public.ticket_questions (id) on delete cascade,
  title       text not null,
  body        text not null default '',
  url         text not null default '/bei-mir',
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  devices_ok  int not null default 0,
  error       text
);
create index if not exists push_messages_open_idx on public.push_messages (created_at) where sent_at is null;

alter table public.ticket_questions enable row level security;
alter table public.ticket_history   enable row level security;
alter table public.push_devices     enable row level security;
alter table public.push_messages    enable row level security;

-- read: only the two people of a question (and admins); writing only through the functions below
drop policy if exists ticket_questions_mfa on public.ticket_questions;
create policy ticket_questions_mfa on public.ticket_questions as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists ticket_questions_read on public.ticket_questions;
create policy ticket_questions_read on public.ticket_questions for select to authenticated
  using (asked_by = (select auth.uid()) or asked_to = (select auth.uid()) or public.is_admin());

drop policy if exists ticket_history_mfa on public.ticket_history;
create policy ticket_history_mfa on public.ticket_history as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists ticket_history_read on public.ticket_history;
create policy ticket_history_read on public.ticket_history for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.ticket_questions q
     where q.id = ticket_history.question_id and (q.asked_by = (select auth.uid()) or q.asked_to = (select auth.uid()))));

drop policy if exists push_devices_mfa on public.push_devices;
create policy push_devices_mfa on public.push_devices as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists push_devices_own on public.push_devices;
create policy push_devices_own on public.push_devices for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.ticket_questions, public.ticket_history, public.push_devices, public.push_messages from anon;
revoke insert, update, delete on table public.ticket_questions, public.ticket_history, public.push_devices from authenticated;
revoke all on table public.push_messages from authenticated;
grant select on table public.ticket_questions, public.ticket_history, public.push_devices to authenticated;
grant all on table public.ticket_questions, public.ticket_history, public.push_devices, public.push_messages to service_role;
grant usage, select on sequence public.ticket_history_id_seq to service_role;

-- new bell kinds
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage'));

-- ---------------------------------------------------------------------
-- 2. Helpers
-- ---------------------------------------------------------------------
-- for now only management and IT & KI take part (build package: no further roles)
create or replace function public.question_partner(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_role(p_user, 'admin') or public.has_role(p_user, 'management');
$$;

-- the people one can ask (for the form on the ticket page)
create or replace function public.question_partners()
returns table (id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select pr.id, coalesce(nullif(pr.full_name, ''), pr.email)::text
    from public.profiles pr
   where (auth.jwt() ->> 'aal') = 'aal2' and pr.is_active and not pr.is_test and not pr.is_placeholder
     and public.question_partner(pr.id)
   order by 2;
$$;

-- who is on it (rule Z1): calculated, never stored
create or replace function public.question_with(q public.ticket_questions)
returns uuid
language sql immutable
as $$
  select case
    when q.status = 'erledigt' then null
    when q.status = 'offen' then q.asked_to
    else q.asked_by          -- rueckfrage or beantwortet
  end;
$$;

-- bell + phone for one person
create or replace function public.question_notify(p_user uuid, p_kind text, p_q public.ticket_questions, p_actor uuid, p_body text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_key text;
  v_title text;
begin
  if p_user is null or p_user = p_actor then
    return;
  end if;
  select t.key into v_key from public.it_tickets t where t.id = p_q.ticket_id;
  v_title := case p_kind
    when 'frage_neu' then 'Frage: ' || p_q.title
    when 'frage_antwort' then 'Antwort: ' || p_q.title
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, v_key || ' ' || p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120), left(coalesce(v_key || ' · ', '') || coalesce(p_body, ''), 240),
          '/bei-mir#f-' || p_q.id);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Ask, answer, follow-up, seen
-- ---------------------------------------------------------------------
create or replace function public.question_ask(
  p_ticket uuid, p_to uuid, p_title text, p_short text, p_suggestion text, p_choices jsonb,
  p_more text default '', p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_choices jsonb;
  q public.ticket_questions;
begin
  if not public.question_partner(v_who) or not public.question_partner(p_to) or p_to = v_who then
    raise exception 'not allowed';
  end if;
  if not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  -- answers to tap: trimmed, without empty ones and doubles, at most 3
  select coalesce(jsonb_agg(c order by n), '[]'::jsonb) into v_choices
    from (select distinct on (lower(trim(x))) trim(x) c, n
            from jsonb_array_elements_text(coalesce(p_choices, '[]'::jsonb)) with ordinality e(x, n)
           where trim(x) <> '' order by lower(trim(x)), n) s;
  if jsonb_array_length(v_choices) > 3 then
    raise exception 'too many choices';
  end if;

  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, title, short_text, more_context, suggestion, choices)
  values (p_ticket, v_who, p_to, auth.uid(), trim(p_title), trim(coalesce(p_short, '')), trim(coalesce(p_more, '')),
          nullif(trim(coalesce(p_suggestion, '')), ''), v_choices)
  returning * into q;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'frage', q.title);
  perform public.question_notify(p_to, 'frage_neu', q, v_who, coalesce(q.suggestion, q.short_text));
  return q.id;
end;
$$;

-- answer (also "Antwort ändern" when already answered)
create or replace function public.question_answer(p_question uuid, p_kind text, p_text text default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_old text;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_to <> v_who or q.status not in ('offen', 'beantwortet', 'erledigt') then
    raise exception 'not allowed';
  end if;
  if p_kind not in ('ja', 'ja_zusatz', 'nein', 'auswahl') then
    raise exception 'invalid answer';
  end if;
  if p_kind in ('ja_zusatz', 'nein', 'auswahl') and v_text is null then
    raise exception 'reason required';
  end if;
  if p_kind = 'auswahl' and not (q.choices ? v_text) then
    raise exception 'invalid answer';
  end if;
  if p_kind = 'ja' then
    v_text := null;
  end if;

  v_old := case when q.answer_kind is null then null
                else q.answer_kind || coalesce(': ' || q.answer_text, '') || ' (' || to_char(q.answered_at at time zone 'Europe/Berlin', 'DD.MM.YYYY HH24:MI') || ')' end;

  update public.ticket_questions
     set status = 'beantwortet', answer_kind = p_kind, answer_text = v_text, answered_at = now(),
         with_since = now(), reminded = false, updated_at = now()
   where id = q.id
  returning * into q;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), case when v_old is null then 'antwort' else 'antwort_geaendert' end,
          v_old, p_kind || coalesce(': ' || v_text, ''));
  perform public.question_notify(q.asked_by, 'frage_antwort', q, v_who,
    case p_kind when 'ja' then 'Ja' when 'ja_zusatz' then 'Ja, mit Zusatz: ' || v_text when 'nein' then 'Nein: ' || v_text else v_text end
    || case when v_old is null then '' else ' (Antwort geändert)' end);
end;
$$;

-- "Rückfrage": the person asked needs something first; it goes back to the person who asked (rule A3)
create or replace function public.question_followup(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_to <> v_who or q.status <> 'offen' then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;
  update public.ticket_questions
     set status = 'rueckfrage', followup_text = v_text, followup_at = now(), with_since = now(), reminded = false, updated_at = now()
   where id = q.id
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage', v_text);
  perform public.question_notify(q.asked_by, 'frage_rueckfrage', q, v_who, v_text);
end;
$$;

-- the person who asked answers the follow-up question; then the question is with the person asked again
create or replace function public.question_followup_answer(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_by <> v_who or q.status <> 'rueckfrage' then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;
  -- the answer becomes part of the context; the follow-up stays in the history
  update public.ticket_questions
     set status = 'offen',
         more_context = concat_ws(E'\n\n', nullif(more_context, ''), 'Rückfrage: ' || followup_text || E'\n' || 'Antwort: ' || v_text),
         followup_text = null, followup_at = null, with_since = now(), reminded = false, updated_at = now()
   where id = q.id
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage_antwort', v_text);
  perform public.question_notify(q.asked_to, 'frage_neu', q, v_who, 'Antwort auf deine Rückfrage: ' || v_text);
end;
$$;

-- "Gesehen": the person who asked has read the answer → done
create or replace function public.question_seen(p_question uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_by <> v_who or q.status <> 'beantwortet' then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Phone: register / remove a device (own only)
-- ---------------------------------------------------------------------
create or replace function public.push_device_save(p_endpoint text, p_p256dh text, p_auth text, p_label text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or auth.uid() is null then
    raise exception 'not allowed';
  end if;
  if coalesce(p_endpoint, '') not like 'https://%' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'invalid';
  end if;
  insert into public.push_devices (user_id, endpoint, p256dh, auth, label)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_label, 60))
  on conflict (endpoint) do update
     set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
         label = excluded.label, failures = 0;
end;
$$;

create or replace function public.push_device_remove(p_endpoint text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or auth.uid() is null then
    raise exception 'not allowed';
  end if;
  delete from public.push_devices where endpoint = p_endpoint and user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Rights on the functions
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'question_partner(uuid)', 'question_partners()', 'question_with(public.ticket_questions)',
    'question_notify(uuid, text, public.ticket_questions, uuid, text)',
    'question_ask(uuid, uuid, text, text, text, jsonb, text, uuid)', 'question_answer(uuid, text, text, uuid)',
    'question_followup(uuid, text, uuid)', 'question_followup_answer(uuid, text, uuid)', 'question_seen(uuid, uuid)',
    'push_device_save(text, text, text, text)', 'push_device_remove(text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
  end loop;
end $$;
revoke execute on function public.question_notify(uuid, text, public.ticket_questions, uuid, text) from authenticated;
grant execute on function public.question_partner(uuid), public.question_partners(), public.question_with(public.ticket_questions),
  public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid), public.question_answer(uuid, text, text, uuid),
  public.question_followup(uuid, text, uuid), public.question_followup_answer(uuid, text, uuid), public.question_seen(uuid, uuid),
  public.push_device_save(text, text, text, text), public.push_device_remove(text)
  to authenticated;
