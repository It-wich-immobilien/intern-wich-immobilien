-- 0117 – WICH-26.2 Teil A: Aufgaben geben – „+ Neu“ der Geschäftsführung und Tag zusagen
-- Baupaket: 1-speichern.md (Art Aufgabe), 2-regeln.md T1–T4, Bildschirme 2-01 bis 2-07.
-- Eine Aufgabe ist ein Eintrag in ticket_questions (kind 'aufgabe', wie Frage, Info, Bitte aus Schritt 1)
-- und hat immer ein normales Ticket mit Nummer (it_tickets, Serie WICH). Das Ticket-Board zeigt den Stand weiter:
-- wartet_auf_tag → neu · in_arbeit, neu_planen, ueberfaellig → in_arbeit · zur_freigabe → pruefung · erledigt → erledigt.

-- ---------- Art und Status ----------
alter table public.ticket_questions drop constraint if exists ticket_questions_kind_check;
alter table public.ticket_questions add constraint ticket_questions_kind_check
  check (kind in ('frage', 'info', 'bitte', 'aufgabe'));
alter table public.ticket_questions drop constraint if exists ticket_questions_status_check;
alter table public.ticket_questions add constraint ticket_questions_status_check
  check (status in ('offen', 'beantwortet', 'erledigt', 'rueckgaengig_machen', 'ungelesen',
                    'wartet_auf_tag', 'in_arbeit', 'zur_freigabe', 'neu_planen', 'ueberfaellig'));
alter table public.ticket_questions drop constraint if exists ticket_questions_kind_status_check;
alter table public.ticket_questions add constraint ticket_questions_kind_status_check check (
  (kind = 'frage' and status in ('offen', 'beantwortet', 'erledigt', 'rueckgaengig_machen'))
  or (kind = 'info' and status in ('ungelesen', 'erledigt'))
  or (kind = 'bitte' and status in ('offen', 'erledigt'))
  or (kind = 'aufgabe' and status in ('wartet_auf_tag', 'in_arbeit', 'zur_freigabe', 'neu_planen', 'ueberfaellig', 'erledigt')));

-- ---------- Was eine Aufgabe zusätzlich braucht (ab dem ersten Tag mitschreiben, für Schritt 4) ----------
alter table public.ticket_questions add column if not exists due_at timestamptz;        -- zugesagt bis (Tag 18 Uhr, bei Eiligem die Stunde)
alter table public.ticket_questions add column if not exists first_due date;            -- erster_tag (T4)
alter table public.ticket_questions add column if not exists urgent_reason text;        -- „Eilig, weil“ (Olivia Regel 7)
alter table public.ticket_questions add column if not exists broken boolean not null default false;  -- kaputt (T2)
alter table public.ticket_questions add column if not exists round int not null default 0;           -- runde (F1)
alter table public.ticket_questions add column if not exists important boolean not null default false; -- wichtig (T10)

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'bitte', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag', 'bitte_erledigt', 'bitte_geht_nicht', 'gesendet_geaendert',
  'aufgabe', 'tag_zugesagt', 'neuer_tag', 'verstrichen', 'fertig', 'freigegeben', 'zurueckgegeben', 'wichtig'));

-- ---------- Wer ist dran (1-speichern.md), mit Aufgaben ----------
-- Eine Aufgabe schreibt die Geschäftsführung (asked_by) an IT & KI (asked_to).
create or replace function public.question_with(q public.ticket_questions)
returns uuid
language sql immutable
as $$
  select case
    when q.status = 'erledigt' then null
    when q.followup_at is not null then case when q.followup_by = q.asked_by then q.asked_to else q.asked_by end
    when q.kind = 'info' then q.asked_to
    when q.kind = 'frage' and q.status = 'offen' then q.asked_to
    when q.kind = 'bitte' and q.status = 'offen' then q.asked_to
    when q.kind = 'aufgabe' and q.status = 'zur_freigabe' then q.asked_by   -- Geschäftsführung gibt frei
    when q.kind = 'aufgabe' then q.asked_to                                   -- alles andere: IT & KI
    else q.asked_by
  end;
$$;

-- ---------- Meldung: „Aufgabe: …“ statt „Frage: …“ ----------
create or replace function public.question_notify(p_user uuid, p_kind text, p_q public.ticket_questions, p_actor uuid, p_body text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_title text;
begin
  if p_user is null or p_user = p_actor then
    return;
  end if;
  v_title := case p_kind
    when 'frage_neu' then case p_q.kind when 'bitte' then 'Bitte: ' when 'aufgabe' then 'Aufgabe: ' else 'Frage: ' end || p_q.title
    when 'frage_antwort' then 'Antwort: ' || p_q.title
    when 'frage_info' then 'Info: ' || p_q.title
    when 'frage_erinnerung' then 'Erinnerung: ' || p_q.title
    when 'frage_rueckgaengig' then 'Rückgängig machen: ' || p_q.title
    when 'frage_zurueck' then 'Zurückgenommen: ' || p_q.title
    when 'frage_nachtrag' then 'Nachtrag: ' || p_q.title
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120), left(coalesce(p_body, ''), 240), '/bei-mir?f=' || p_q.id);
end;
$$;

-- ---------- Ticket-Board folgt der Aufgabe ----------
create or replace function public.task_sync_ticket()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'aufgabe' and new.ticket_id is not null
     and (tg_op = 'INSERT' or new.status is distinct from old.status or new.due_at is distinct from old.due_at) then
    update public.it_tickets t
       set status = case new.status when 'wartet_auf_tag' then 'neu' when 'zur_freigabe' then 'pruefung'
                                    when 'erledigt' then 'erledigt' else 'in_arbeit' end,
           due_date = coalesce((new.due_at at time zone 'Europe/Berlin')::date, t.due_date),
           done_at = case when new.status = 'erledigt' then coalesce(t.done_at, now()) else null end,
           updated_at = now()
     where t.id = new.ticket_id;
  end if;
  return new;
end;
$$;
drop trigger if exists task_sync_ticket on public.ticket_questions;
create trigger task_sync_ticket after insert or update on public.ticket_questions
  for each row execute function public.task_sync_ticket();

-- ---------- Datum auf Deutsch, z. B. „Freitag, 8. Januar“ ----------
create or replace function public.de_day(p_day date)
returns text
language sql immutable
as $$
  select (array['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'])[extract(isodow from p_day)::int]
         || ', ' || extract(day from p_day)::int || '. '
         || (array['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'])[extract(month from p_day)::int];
$$;

-- ---------- 2-01 bis 2-03: Die Geschäftsführung gibt eine Aufgabe ----------
-- p_facts: Angaben von Olivia (KI), z. B. „Fertig, wenn“, die Antwort auf ihre eine Frage, „Noch offen, klärt IT & KI“.
create or replace function public.task_create(
  p_to uuid, p_title text, p_short text, p_more text, p_facts jsonb,
  p_urgent text default null, p_broken boolean default false, p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_ticket uuid;
  q public.ticket_questions;
begin
  if not public.question_partner(v_who) or not public.question_partner(p_to) or p_to = v_who
     or not exists (select 1 from public.user_roles r where r.user_id = v_who and r.role = 'management') then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  insert into public.it_tickets (series, title, description, priority, reporter, assignee, reviewer, created_by, status)
  values ('WICH', left(trim(p_title), 200), trim(coalesce(p_short, '')),
          case when nullif(trim(coalesce(p_urgent, '')), '') is not null then 'dringend' else 'normal' end,
          v_who, p_to, v_who, v_who, 'neu')
  returning id into v_ticket;

  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context,
                                       choices, facts, urgent_reason, broken)
  values (v_ticket, v_who, p_to, auth.uid(), 'aufgabe', 'wartet_auf_tag', trim(p_title), trim(coalesce(p_short, '')),
          trim(coalesce(p_more, '')), '[]'::jsonb, public.question_clean_facts(p_facts),
          nullif(trim(coalesce(p_urgent, '')), ''), coalesce(p_broken, false))
  returning * into q;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (v_ticket, q.id, v_who, auth.uid(), 'aufgabe', q.title);
  perform public.question_notify(p_to, 'frage_neu', q, v_who, q.short_text);
  return q.id;
end;
$$;

-- ---------- 2-05 bis 2-07: IT & KI sagt einen Tag zu (T1, T4) ----------
-- p_due: der zugesagte Zeitpunkt (Tag 18 Uhr, bei Eiligem die Stunde). Info an die Geschäftsführung „… fertig bis …“.
create or replace function public.task_commit(p_id uuid, p_due timestamptz, p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_day date := (p_due at time zone 'Europe/Berlin')::date;
  v_when text;
  v_info uuid;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_to <> v_who or q.status <> 'wartet_auf_tag' or q.followup_at is not null then
    raise exception 'not allowed';
  end if;
  if p_due is null or v_day < (now() at time zone 'Europe/Berlin')::date or not public.is_working_day(v_day) then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions
     set status = 'in_arbeit', due_at = p_due, first_due = coalesce(first_due, v_day), updated_at = now()
   where id = q.id;
  v_when := case when q.urgent_reason is not null
                 then case when v_day = (now() at time zone 'Europe/Berlin')::date then 'heute' else public.de_day(v_day) end
                      || ' bis ' || to_char(p_due at time zone 'Europe/Berlin', 'FMHH24') || ' Uhr'
                 else public.de_day(v_day) end;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'tag_zugesagt', null, to_char(p_due, 'YYYY-MM-DD"T"HH24:MI:SSOF'));
  -- T4: Info an die Geschäftsführung
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts)
  values (q.ticket_id, v_who, q.asked_by, auth.uid(), 'info', 'ungelesen',
          left(q.title || ' – fertig bis ' || v_when, 200), 'Es geht um „' || q.title || '“.', '', '[]'::jsonb, '[]'::jsonb)
  returning id into v_info;
  perform public.question_notify(q.asked_by, 'frage_info', (select x from public.ticket_questions x where x.id = v_info), v_who,
                                 'Fertig bis ' || v_when);
  return q.id;
end;
$$;

revoke all on function public.task_create(uuid, text, text, text, jsonb, text, boolean, uuid) from public, anon;
grant execute on function public.task_create(uuid, text, text, text, jsonb, text, boolean, uuid) to authenticated, service_role;
revoke all on function public.task_commit(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.task_commit(uuid, timestamptz, uuid) to authenticated, service_role;
revoke all on function public.de_day(date) from public, anon;
grant execute on function public.de_day(date) to authenticated, service_role;

-- ---------- 2-09: IT & KI beantwortet eine Frage der Geschäftsführung (A7) ----------
-- Die Frage ist erledigt. Die Antwort kommt als Info, der erste Satz ist die Überschrift.
create or replace function public.question_reply(p_id uuid, p_text text, p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := trim(coalesce(p_text, ''));
  v_first text;
  v_info uuid;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'frage' or q.status <> 'offen' or q.asked_to <> v_who or q.followup_at is not null
     or not exists (select 1 from public.user_roles r where r.user_id = q.asked_by and r.role = 'management') then
    raise exception 'not allowed';
  end if;
  if v_text = '' then
    raise exception 'missing fields';
  end if;
  v_first := coalesce(substring(v_text from '^(.{1,200}?[.!?])(\s|$)'), left(split_part(v_text, E'\n', 1), 200));
  update public.ticket_questions
     set status = 'erledigt', answer_kind = 'auswahl', answer_text = v_text, answered_at = now(), updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'antwort', v_text);
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts, source_question)
  values (q.ticket_id, v_who, q.asked_by, auth.uid(), 'info', 'ungelesen', v_first,
          'Es geht um „' || q.title || '“.', case when v_text = v_first then '' else v_text end, '[]'::jsonb, '[]'::jsonb, q.id)
  returning id into v_info;
  perform public.question_notify(q.asked_by, 'frage_antwort', (select x from public.ticket_questions x where x.id = v_info), v_who, v_first);
  return v_info;
end;
$$;
revoke all on function public.question_reply(uuid, text, uuid) from public, anon;
grant execute on function public.question_reply(uuid, text, uuid) to authenticated, service_role;
