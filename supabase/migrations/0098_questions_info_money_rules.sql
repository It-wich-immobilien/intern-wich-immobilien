-- =====================================================================
-- intern-wich-immobilien – WICH-26.1 (rest of step 1): exactly one reminder, infos, money, rules.
-- Rules from the management's build package (Fassung 5.2, 2-regeln.md):
--   M2  exactly one reminder per question and change of side: next working day at 8:00 (Berlin)
--       working day = Mon–Fri without Bavarian holidays (table public_holidays)
--   Z2/Z3 the scheduled job checks every few minutes; everything due fires exactly once
--   Info: read only; "Gesehen" closes it. A6: "Rückfrage" closes the info and opens a new question ("Es geht um …")
--   G1  one-off purchase up to 50 €: IT & KI decides alone → info to management with the month status
--   G2  only while all own purchases of the calendar month stay ≤ 200 €; otherwise it is a question
--   G3  anything that costs money regularly is always a question
--   G4  the two amounts can be changed by management; new values apply at once
--   G5  "Ist gebucht" records the expense with date
--   G6  answer of management contains "immer", "ab jetzt", "ab sofort", "jedes Mal", "künftig", "in Zukunft"
--       (and no question mark) → exactly one question "Soll das ab jetzt immer gelten?"
--   G7  rules can be changed and switched off, never deleted; no doubles
--
-- Run:  npx supabase db push --remote   (main folder)
-- Needs 0001–0097.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Working days (Bavaria). Niclas' list reaches May 2027; the rest of 2027 added (same rules).
-- ---------------------------------------------------------------------
create table if not exists public.public_holidays (
  day  date primary key,
  name text not null
);
insert into public.public_holidays (day, name) values
  ('2026-12-25', '1. Weihnachtstag'), ('2026-12-26', '2. Weihnachtstag'),
  ('2027-01-01', 'Neujahr'), ('2027-01-06', 'Heilige Drei Könige'),
  ('2027-03-26', 'Karfreitag'), ('2027-03-29', 'Ostermontag'),
  ('2027-05-01', 'Tag der Arbeit'), ('2027-05-06', 'Christi Himmelfahrt'),
  ('2027-05-17', 'Pfingstmontag'), ('2027-05-27', 'Fronleichnam'),
  ('2027-08-15', 'Mariä Himmelfahrt'), ('2027-10-03', 'Tag der Deutschen Einheit'),
  ('2027-11-01', 'Allerheiligen'), ('2027-12-25', '1. Weihnachtstag'), ('2027-12-26', '2. Weihnachtstag')
on conflict (day) do nothing;
alter table public.public_holidays enable row level security;
drop policy if exists public_holidays_read on public.public_holidays;
create policy public_holidays_read on public.public_holidays for select to authenticated using (true);
revoke all on table public.public_holidays from anon;
grant select on table public.public_holidays to authenticated;
grant all on table public.public_holidays to service_role;

create or replace function public.is_working_day(p_day date)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select extract(isodow from p_day) < 6 and not exists (select 1 from public.public_holidays h where h.day = p_day);
$$;

-- next working day after the day of p_at, at 8:00 German time
create or replace function public.next_working_day_8(p_at timestamptz)
returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  d date := (p_at at time zone 'Europe/Berlin')::date + 1;
begin
  while not public.is_working_day(d) loop
    d := d + 1;
  end loop;
  return (d + time '08:00') at time zone 'Europe/Berlin';
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Kinds of questions: frage (normal), info (read only), regel (G6 "Soll das ab jetzt immer gelten?")
-- ---------------------------------------------------------------------
alter table public.ticket_questions add column if not exists kind text not null default 'frage';
alter table public.ticket_questions drop constraint if exists ticket_questions_kind_check;
alter table public.ticket_questions add constraint ticket_questions_kind_check check (kind in ('frage', 'info', 'regel'));
alter table public.ticket_questions add column if not exists source_question uuid references public.ticket_questions (id) on delete set null;
alter table public.ticket_questions add column if not exists remind_at timestamptz;   -- M2: when the one reminder is due
create index if not exists ticket_questions_remind_idx on public.ticket_questions (remind_at) where not reminded and remind_at is not null;

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung'));

-- the one reminder is due on the next working day at 8:00 after the question changed side
create or replace function public.question_set_remind()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'info' or new.status not in ('offen', 'rueckfrage') then
    new.remind_at := null;
  elsif tg_op = 'INSERT' or new.with_since is distinct from old.with_since or new.status is distinct from old.status then
    new.remind_at := public.next_working_day_8(new.with_since);
    new.reminded := false;
  end if;
  return new;
end;
$$;
drop trigger if exists ticket_questions_remind on public.ticket_questions;
create trigger ticket_questions_remind before insert or update on public.ticket_questions
  for each row execute function public.question_set_remind();
update public.ticket_questions set remind_at = public.next_working_day_8(with_since)
 where status in ('offen', 'rueckfrage') and not reminded and remind_at is null;

-- bell + phone (replaces 0097): knows infos and reminders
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
    when 'frage_info' then 'Info: ' || p_q.title
    when 'frage_erinnerung' then 'Erinnerung: ' || p_q.title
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
revoke execute on function public.question_notify(uuid, text, public.ticket_questions, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Infos
-- ---------------------------------------------------------------------
create or replace function public.question_inform(p_ticket uuid, p_to uuid, p_title text, p_short text, p_more text default '', p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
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
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, title, short_text, more_context)
  values (p_ticket, v_who, p_to, auth.uid(), 'info', trim(p_title), trim(coalesce(p_short, '')), trim(coalesce(p_more, '')))
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'info', q.title);
  perform public.question_notify(p_to, 'frage_info', q, v_who, q.short_text);
  return q.id;
end;
$$;

-- answer (replaces 0097): not for infos; answer of management with "immer" … → one rule question (G6);
-- a purchase question decides the purchase (G1–G3)
create or replace function public.question_answer(p_question uuid, p_kind text, p_text text default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_old text;
  r public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.kind = 'info' or q.asked_to <> v_who or q.status not in ('offen', 'beantwortet', 'erledigt') then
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

  -- purchase question (G1–G3): yes → approved, no → declined (also when the answer is changed later)
  update public.it_purchases
     set status = case when p_kind = 'nein' then 'abgelehnt' when status = 'gebucht' then 'gebucht' else 'genehmigt' end,
         updated_at = now()
   where question_id = q.id;

  -- rule question (G6) answered yes → rule (G7: no doubles)
  if q.kind = 'regel' and p_kind in ('ja', 'ja_zusatz') then
    insert into public.ticket_rules (text, source_question, created_by)
    values (trim(coalesce(q.suggestion, q.short_text) || coalesce(' – ' || v_text, '')), q.id, v_who)
    on conflict do nothing;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (q.ticket_id, q.id, v_who, auth.uid(), 'regel_angelegt', coalesce(q.suggestion, q.short_text));
  end if;

  -- G6: management writes "immer", "ab jetzt" … (not a question) → ask exactly once whether it should always apply
  if q.kind = 'frage' and public.has_role(v_who, 'management') and v_text is not null and position('?' in v_text) = 0
     and v_text ~* '(^|[^[:alpha:]])(immer|ab jetzt|ab sofort|jedes mal|künftig|kuenftig|in zukunft)([^[:alpha:]]|$)'
     and not exists (select 1 from public.ticket_questions x where x.source_question = q.id and x.kind = 'regel') then
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, title, short_text, suggestion, source_question)
    values (q.ticket_id, q.asked_by, v_who, auth.uid(), 'regel', 'Soll das ab jetzt immer gelten?',
            'Aus deiner Antwort auf „' || q.title || '“.', v_text, q.id)
    returning * into r;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (r.ticket_id, r.id, q.asked_by, auth.uid(), 'frage', r.title);
    perform public.question_notify(v_who, 'frage_neu', r, null, v_text);
  end if;
end;
$$;

-- "Rückfrage" (replaces 0097): on an info it closes the info and opens a new question (A6)
create or replace function public.question_followup(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  n public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_to <> v_who or q.status <> 'offen' then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;
  if q.kind = 'info' then
    update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what) values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, title, short_text, source_question)
    values (q.ticket_id, v_who, q.asked_by, auth.uid(), 'frage', left(v_text, 200), 'Es geht um: ' || q.title, q.id)
    returning * into n;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (n.ticket_id, n.id, v_who, auth.uid(), 'frage', n.title);
    perform public.question_notify(q.asked_by, 'frage_neu', n, v_who, 'Es geht um: ' || q.title);
    return;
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

-- "Gesehen" (replaces 0097): the asker closes an answered question, the recipient closes an info
create or replace function public.question_seen(p_question uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found
     or not ((q.kind = 'info' and q.asked_to = v_who and q.status = 'offen')
          or (q.kind <> 'info' and q.asked_by = v_who and q.status = 'beantwortet')) then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Reminder (M2, Z2/Z3): called by the scheduled job with the secret key
-- ---------------------------------------------------------------------
create or replace function public.question_remind_due()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  q public.ticket_questions;
  n int := 0;
begin
  for q in
    select * from public.ticket_questions
     where not reminded and remind_at is not null and remind_at <= now()
       and kind <> 'info' and status in ('offen', 'rueckfrage')
     order by remind_at
     for update skip locked
  loop
    update public.ticket_questions set reminded = true where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, what, new_value)
    values (q.ticket_id, q.id, 'erinnert', case when q.status = 'offen' then 'an ' || q.asked_to else 'an ' || q.asked_by end);
    perform public.question_notify(case when q.status = 'offen' then q.asked_to else q.asked_by end,
      'frage_erinnerung', q, null, coalesce(case when q.status = 'rueckfrage' then 'Rückfrage: ' || q.followup_text end, q.suggestion, q.short_text));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Money (G1–G5)
-- ---------------------------------------------------------------------
create table if not exists public.ticket_settings (
  id            int primary key default 1 check (id = 1),
  single_limit  numeric(10, 2) not null default 50 check (single_limit >= 0),
  month_limit   numeric(10, 2) not null default 200 check (month_limit >= 0),
  updated_by    uuid references public.profiles (id) on delete set null,
  updated_at    timestamptz not null default now()
);
insert into public.ticket_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.it_purchases (
  id           uuid primary key default gen_random_uuid(),
  ticket_id    uuid not null references public.it_tickets (id) on delete cascade,
  question_id  uuid references public.ticket_questions (id) on delete set null,
  what         text not null check (length(trim(what)) between 1 and 200),
  amount       numeric(10, 2) not null check (amount > 0 and amount < 1000000),
  recurring    boolean not null default false,
  decided      text not null check (decided in ('selbst', 'gefragt')),
  status       text not null check (status in ('offen', 'genehmigt', 'abgelehnt', 'gebucht')),
  booked_at    timestamptz,
  created_by   uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists it_purchases_ticket_idx on public.it_purchases (ticket_id, created_at);
create index if not exists it_purchases_month_idx on public.it_purchases (created_by, created_at);

alter table public.ticket_settings enable row level security;
alter table public.it_purchases enable row level security;
drop policy if exists ticket_settings_read on public.ticket_settings;
create policy ticket_settings_read on public.ticket_settings for select to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2' and public.question_partner(auth.uid()));
drop policy if exists it_purchases_read on public.it_purchases;
create policy it_purchases_read on public.it_purchases for select to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2' and public.question_partner(auth.uid()));
revoke all on table public.ticket_settings, public.it_purchases from anon;
revoke insert, update, delete on table public.ticket_settings, public.it_purchases from authenticated;
grant select on table public.ticket_settings, public.it_purchases to authenticated;
grant all on table public.ticket_settings, public.it_purchases to service_role;

-- own purchases of the calendar month (German time) that count against the month limit
create or replace function public.purchases_month_total(p_user uuid, p_at timestamptz default now())
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount), 0)
    from public.it_purchases
   where created_by = p_user and status in ('genehmigt', 'gebucht')
     and date_trunc('month', created_at at time zone 'Europe/Berlin') = date_trunc('month', p_at at time zone 'Europe/Berlin');
$$;

-- "Kauf melden": decides by the rules whether it is an info or a question to management
create or replace function public.purchase_report(p_ticket uuid, p_to uuid, p_what text, p_amount numeric, p_recurring boolean,
                                                  p_why text default '', p_as uuid default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  s public.ticket_settings;
  v_total numeric;
  v_amount numeric := round(p_amount, 2);
  v_eur text;
  v_reason text;
  v_qid uuid;
  v_month text := (array['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'])
                   [extract(month from now() at time zone 'Europe/Berlin')::int];
begin
  if not public.question_partner(v_who) or not public.has_role(p_to, 'management') or p_to = v_who then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_what), '') = '' or v_amount is null or v_amount <= 0 then
    raise exception 'missing fields';
  end if;
  select * into s from public.ticket_settings where id = 1;
  v_total := public.purchases_month_total(v_who);
  v_eur := replace(to_char(v_amount, 'FM999990.00'), '.', ',') || ' €';

  if not p_recurring and v_amount <= s.single_limit and v_total + v_amount <= s.month_limit then
    -- G1: decided alone → info with the month status
    v_qid := public.question_inform(p_ticket, p_to, 'Kauf: ' || trim(p_what) || ' (' || v_eur || ')',
      'Selbst entschieden (bis ' || trim(to_char(s.single_limit, 'FM9990')) || ' €). Stand ' || v_month || ': '
        || replace(to_char(v_total + v_amount, 'FM999990.00'), '.', ',') || ' € von ' || trim(to_char(s.month_limit, 'FM99990')) || ' €.'
        || coalesce(' ' || nullif(trim(p_why), ''), ''),
      '', p_as);
    insert into public.it_purchases (ticket_id, question_id, what, amount, recurring, decided, status, created_by)
    values (p_ticket, v_qid, trim(p_what), v_amount, false, 'selbst', 'genehmigt', v_who);
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (p_ticket, v_qid, v_who, auth.uid(), 'kauf_gemeldet', trim(p_what) || ' ' || v_eur || ' (selbst)');
    return 'info';
  end if;

  -- G2/G3: a question
  v_reason := case
    when p_recurring then 'Kostet regelmäßig – das ist immer eine Frage.'
    when v_amount > s.single_limit then 'Über ' || trim(to_char(s.single_limit, 'FM9990')) || ' € – das ist eine Frage.'
    else 'Mit diesem Kauf wären es ' || replace(to_char(v_total + v_amount, 'FM999990.00'), '.', ',') || ' € im ' || v_month
         || ' – mehr als ' || trim(to_char(s.month_limit, 'FM99990')) || ' €.'
  end;
  v_qid := public.question_ask(p_ticket, p_to, 'Kauf: ' || trim(p_what) || ' (' || v_eur || (case when p_recurring then ' regelmäßig' else '' end) || ')?',
    v_reason || coalesce(' ' || nullif(trim(p_why), ''), ''), 'Kaufen', '[]'::jsonb, '', p_as);
  insert into public.it_purchases (ticket_id, question_id, what, amount, recurring, decided, status, created_by)
  values (p_ticket, v_qid, trim(p_what), v_amount, coalesce(p_recurring, false), 'gefragt', 'offen', v_who);
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, v_qid, v_who, auth.uid(), 'kauf_gemeldet', trim(p_what) || ' ' || v_eur || ' (Frage)');
  return 'frage';
end;
$$;

-- "Ist gebucht" (G5)
create or replace function public.purchase_booked(p_purchase uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  p public.it_purchases;
begin
  select * into p from public.it_purchases where id = p_purchase for update;
  if not found or p.created_by <> v_who or p.status <> 'genehmigt' then
    raise exception 'not allowed';
  end if;
  update public.it_purchases set status = 'gebucht', booked_at = now(), updated_at = now() where id = p.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p.ticket_id, p.question_id, v_who, auth.uid(), 'kauf_gebucht', p.what);
end;
$$;

-- G4: management changes the amounts
create or replace function public.ticket_limits_set(p_single numeric, p_month numeric, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  s public.ticket_settings;
begin
  if not public.has_role(v_who, 'management') then
    raise exception 'not allowed';
  end if;
  if p_single is null or p_month is null or p_single < 0 or p_month < 0 then
    raise exception 'missing fields';
  end if;
  select * into s from public.ticket_settings where id = 1 for update;
  update public.ticket_settings set single_limit = round(p_single, 2), month_limit = round(p_month, 2), updated_by = v_who, updated_at = now() where id = 1;
  insert into public.ticket_history (ticket_id, who, acted_by, what, old_value, new_value)
  select t.id, v_who, auth.uid(), 'grenzen_geaendert', s.single_limit || ' / ' || s.month_limit, round(p_single, 2) || ' / ' || round(p_month, 2)
    from public.it_tickets t where t.series = 'WICH' and t.number = 26 limit 1;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Rules (G6/G7)
-- ---------------------------------------------------------------------
create table if not exists public.ticket_rules (
  id              uuid primary key default gen_random_uuid(),
  text            text not null check (length(trim(text)) between 1 and 1000),
  active          boolean not null default true,
  source_question uuid references public.ticket_questions (id) on delete set null,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id) on delete set null,
  updated_at      timestamptz not null default now()
);
create unique index if not exists ticket_rules_text_uidx on public.ticket_rules (lower(trim(text)));
alter table public.ticket_rules enable row level security;
drop policy if exists ticket_rules_read on public.ticket_rules;
create policy ticket_rules_read on public.ticket_rules for select to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2' and public.question_partner(auth.uid()));
revoke all on table public.ticket_rules from anon;
revoke insert, update, delete on table public.ticket_rules from authenticated;
grant select on table public.ticket_rules to authenticated;
grant all on table public.ticket_rules to service_role;

-- change the wording or switch on/off; never delete (G7)
create or replace function public.ticket_rule_set(p_rule uuid, p_text text, p_active boolean, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  r public.ticket_rules;
begin
  if not public.has_role(v_who, 'management') then
    raise exception 'not allowed';
  end if;
  select * into r from public.ticket_rules where id = p_rule for update;
  if not found or coalesce(trim(p_text), '') = '' then
    raise exception 'missing fields';
  end if;
  update public.ticket_rules set text = trim(p_text), active = coalesce(p_active, r.active), updated_by = v_who, updated_at = now() where id = r.id;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Who is on it (replaces 0097): an info is with the recipient until "Gesehen"
-- ---------------------------------------------------------------------
create or replace function public.question_with(q public.ticket_questions)
returns uuid
language sql immutable
as $$
  select case
    when q.status = 'erledigt' then null
    when q.status = 'offen' then q.asked_to
    else q.asked_by
  end;
$$;

-- the people one can ask, now with "management" (purchases go to management only)
drop function if exists public.question_partners();
create function public.question_partners()
returns table (id uuid, name text, management boolean)
language sql stable security definer set search_path = ''
as $$
  select pr.id, coalesce(nullif(pr.full_name, ''), pr.email)::text, public.has_role(pr.id, 'management')
    from public.profiles pr
   where (auth.jwt() ->> 'aal') = 'aal2' and pr.is_active and not pr.is_test and not pr.is_placeholder
     and public.question_partner(pr.id)
   order by 2;
$$;
revoke execute on function public.question_partners() from public, anon;
grant execute on function public.question_partners() to authenticated;

-- ---------------------------------------------------------------------
-- 8. Rights
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'is_working_day(date)', 'next_working_day_8(timestamptz)', 'question_set_remind()',
    'question_inform(uuid, uuid, text, text, text, uuid)', 'question_remind_due()',
    'purchases_month_total(uuid, timestamptz)', 'purchase_report(uuid, uuid, text, numeric, boolean, text, uuid)',
    'purchase_booked(uuid, uuid)', 'ticket_limits_set(numeric, numeric, uuid)', 'ticket_rule_set(uuid, text, boolean, uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
  end loop;
end $$;
revoke execute on function public.question_remind_due(), public.question_set_remind() from authenticated;
grant execute on function public.question_remind_due() to service_role;
grant execute on function public.is_working_day(date), public.next_working_day_8(timestamptz),
  public.question_inform(uuid, uuid, text, text, text, uuid), public.purchases_month_total(uuid, timestamptz),
  public.purchase_report(uuid, uuid, text, numeric, boolean, text, uuid), public.purchase_booked(uuid, uuid),
  public.ticket_limits_set(numeric, numeric, uuid), public.ticket_rule_set(uuid, text, boolean, uuid)
  to authenticated;
