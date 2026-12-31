-- 0125 – WICH-26.2 Teil B, Baustein 4: „Wichtig“, „Früher nötig“, neu planen (T10 bis T14)
-- Baupaket: 2-regeln.md T10–T14, Bildschirme 2-14 (IT neu planen), 2-21 (GF Aufgabe in Arbeit), 2-22 (GF früher nötig);
-- Texte wie in der Vorführung (2-logik.js planen, 4-bedienen.js wichtig/unwichtig/frueher/nichtfrueher/umplanen).
-- T10: „Wichtig“ bei einer laufenden Aufgabe → Status neu_planen mit fertigem Plan. Läuft sie noch nicht: nur markiert.
-- T11: Plan: in fünf Arbeitstagen, nie später als bisher; wäre das nicht früher, dann morgen. Die nächste zugesagte
--      Aufgabe dazwischen (nicht eilig, nicht wichtig) rückt drei Arbeitstage nach hinten.
-- T12: „So machen“ / „Tage ändern“: jede geänderte Aufgabe bringt eine Info; für die verschobene gilt der neue Tag
--      als erster Tag (die Geschäftsführung hat ihn ausgelöst).
-- T13: „Früher nötig“ mit Grund, danach wie T10.   T14: „Geht nicht früher“ nur mit Grund, alter Tag bleibt, Info.
-- Verlauf (Niclas 26.12.): jeder neue Tag steht mit Grund im Verlauf.

alter table public.ticket_questions add column if not exists earlier_text text;  -- T13: was die Geschäftsführung dazu schreibt
alter table public.ticket_questions add column if not exists plan jsonb;         -- T11: [{id, title, day}] – erste Zeile = diese Aufgabe

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'bitte', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag', 'bitte_erledigt', 'bitte_geht_nicht', 'gesendet_geaendert',
  'aufgabe', 'tag_zugesagt', 'neuer_tag', 'verstrichen', 'fertig', 'freigegeben', 'zurueckgegeben', 'wichtig', 'zurueckgeholt',
  'klappt_gefragt', 'klappt', 'nicht_wichtig', 'frueher_noetig', 'geht_nicht_frueher'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig',
  'frage_zurueck', 'frage_nachtrag', 'frage_klappt', 'frage_ueberfaellig', 'frage_wichtig'));

-- Meldung an IT & KI: „Jetzt wichtig: …“ / „Früher nötig: …“ (frage_wichtig, Text im p_body)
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
    when 'frage_klappt' then coalesce(nullif(p_body, ''), 'Klappt es morgen?') || ' ' || p_q.title
    when 'frage_ueberfaellig' then 'Der Tag ist vorbei: ' || p_q.title
    when 'frage_wichtig' then case when p_q.earlier_text is not null then 'Früher nötig: ' else 'Jetzt wichtig: ' end || p_q.title
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120),
          left(case when p_kind in ('frage_klappt', 'frage_wichtig') then coalesce(p_q.earlier_text, '') else coalesce(p_body, '') end, 240),
          '/bei-mir?f=' || p_q.id);
end;
$$;

-- Arbeitstage weiter (n > 0) oder zurück (n < 0), Tag bleibt sonst gleich (plusAT in der Vorführung)
create or replace function public.plus_working_days(p_day date, p_n int)
returns date
language plpgsql stable security definer set search_path = ''
as $$
declare
  d date := p_day;
  s int := case when p_n < 0 then -1 else 1 end;
  r int := abs(p_n);
begin
  while r > 0 loop
    d := d + s;
    if public.is_working_day(d) then
      r := r - 1;
    end if;
  end loop;
  return d;
end;
$$;

-- T11: den Plan bauen und die Aufgabe auf neu_planen setzen
create or replace function public.task_make_plan(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  q public.ticket_questions;
  a public.ticket_questions;
  v_today date := (now() at time zone 'Europe/Berlin')::date;
  v_old date;
  v_new date;
  v_rows jsonb;
begin
  select * into q from public.ticket_questions where id = p_id;
  v_old := (q.due_at at time zone 'Europe/Berlin')::date;
  v_new := public.plus_working_days(v_today, 5);
  if v_old is not null and v_new >= v_old then
    v_new := public.plus_working_days(v_today, 1);
  end if;
  if v_old is not null and v_new > v_old then
    v_new := v_old;
  end if;
  v_rows := jsonb_build_array(jsonb_build_object('id', q.id, 'title', q.title, 'day', v_new));
  -- die nächste zugesagte Aufgabe dazwischen, weder eilig noch wichtig
  select * into a from public.ticket_questions x
   where x.kind = 'aufgabe' and x.status = 'in_arbeit' and x.id <> q.id and x.asked_to = q.asked_to
     and x.urgent_reason is null and not x.important and x.due_at is not null
     and (x.due_at at time zone 'Europe/Berlin')::date > v_new
     and v_old is not null and (x.due_at at time zone 'Europe/Berlin')::date <= v_old
   order by x.due_at limit 1;
  if a.id is not null then
    v_rows := v_rows || jsonb_build_array(jsonb_build_object('id', a.id, 'title', a.title,
      'day', public.plus_working_days((a.due_at at time zone 'Europe/Berlin')::date, 3)));
  end if;
  update public.ticket_questions set status = 'neu_planen', plan = v_rows, check_state = null, updated_at = now() where id = q.id;
end;
$$;

-- 2-21: „Wichtig“ / „Nicht mehr wichtig“ (Geschäftsführung)
create or replace function public.task_important(p_id uuid, p_on boolean, p_as uuid default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_by <> v_who
     or q.status not in ('wartet_auf_tag', 'in_arbeit', 'neu_planen', 'ueberfaellig') then
    raise exception 'not allowed';
  end if;
  if p_on then
    if q.important then
      return 'schon';
    end if;
    update public.ticket_questions set important = true, updated_at = now() where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what)
    values (q.ticket_id, q.id, v_who, auth.uid(), 'wichtig');
    if q.status = 'in_arbeit' then
      perform public.task_make_plan(q.id);
      perform public.question_notify(q.asked_to, 'frage_wichtig', (select x from public.ticket_questions x where x.id = q.id), v_who, '');
    end if;
    return 'wichtig';
  end if;
  update public.ticket_questions
     set important = false,
         status = case when status = 'neu_planen' then 'in_arbeit' else status end,
         plan = case when status = 'neu_planen' then null else plan end,
         earlier_text = case when status = 'neu_planen' then null else earlier_text end,
         updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'nicht_wichtig');
  return 'unwichtig';
end;
$$;

-- 2-22 (T13): „Früher nötig“ mit Grund (Geschäftsführung), nur bei einer laufenden Aufgabe
create or replace function public.task_earlier(p_id uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_by <> v_who or q.status <> 'in_arbeit' then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_text), '') = '' then
    raise exception 'reason required';
  end if;
  update public.ticket_questions set earlier_text = left(trim(p_text), 500), updated_at = now() where id = q.id;
  perform public.task_make_plan(q.id);
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, reason)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'frueher_noetig', left(trim(p_text), 500));
  perform public.question_notify(q.asked_to, 'frage_wichtig', (select x from public.ticket_questions x where x.id = q.id), v_who, '');
end;
$$;

-- 2-14 (T12): „So machen“ (p_rows null = der Plan, wie er ist) oder „Tage ändern“ (p_rows = [{id, day}])
create or replace function public.task_plan_apply(p_id uuid, p_rows jsonb default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  x public.ticket_questions;
  r jsonb;
  v_day date;
  v_old date;
  v_due timestamptz;
  v_warum text;
  v_info uuid;
  v_today date := (now() at time zone 'Europe/Berlin')::date;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_to <> v_who or q.status <> 'neu_planen' or q.plan is null then
    raise exception 'not allowed';
  end if;
  v_warum := case when q.earlier_text is not null then 'Du brauchst „' || q.title || '“ früher'
                  else 'Du hast „' || q.title || '“ auf „Wichtig“ gesetzt' end;
  for r in select * from jsonb_array_elements(q.plan) loop
    -- „Tage ändern“: der Tag aus der Eingabe, sonst der Tag aus dem Plan
    v_day := coalesce((select (e ->> 'day')::date from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e
                        where e ->> 'id' = r ->> 'id' limit 1), (r ->> 'day')::date);
    if v_day is null or v_day < v_today or not public.is_working_day(v_day) then
      raise exception 'not allowed';
    end if;
    select * into x from public.ticket_questions where id = (r ->> 'id')::uuid for update;
    if x.id is null or x.kind <> 'aufgabe' or x.asked_to <> v_who or (x.id <> q.id and x.status <> 'in_arbeit') then
      continue;  -- die verschobene Aufgabe hat sich inzwischen geändert: nicht anfassen
    end if;
    v_old := (x.due_at at time zone 'Europe/Berlin')::date;
    if x.id <> q.id and v_old = v_day then
      continue;
    end if;
    v_due := case when x.urgent_reason is not null and x.due_at is not null
                  then (v_day + (x.due_at at time zone 'Europe/Berlin')::time) at time zone 'Europe/Berlin'
                  else (v_day + time '18:00') at time zone 'Europe/Berlin' end;
    update public.ticket_questions
       set due_at = v_due,
           first_due = case when x.id <> q.id then v_day else first_due end,   -- T12: von der Geschäftsführung ausgelöst
           check_state = case when public.task_check_at(v_due, x.urgent_reason is not null) <= now() then 'entfaellt' end,
           reply_by = null,
           status = 'in_arbeit',
           plan = case when x.id = q.id then null else plan end,
           earlier_text = case when x.id = q.id then null else earlier_text end,
           updated_at = now()
     where id = x.id;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value, reason)
    values (x.ticket_id, x.id, v_who, auth.uid(), 'neuer_tag',
            to_char(x.due_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), to_char(v_due, 'YYYY-MM-DD"T"HH24:MI:SSOF'), v_warum);
    -- Info an die Geschäftsführung, je geänderte Aufgabe
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts)
    values (x.ticket_id, v_who, x.asked_by, auth.uid(), 'info', 'ungelesen',
            left(x.title || case when x.id = q.id then ': jetzt bis ' || public.de_until(v_day)
                                 else ': erst am ' || public.task_when(v_due, false) end, 200),
            case when x.due_at is null then '' else 'Vorher war es der ' || public.task_when(x.due_at, false) || '.' end, '', '[]'::jsonb,
            case when x.id = q.id then '[]'::jsonb
                 else jsonb_build_array(jsonb_build_object('name', 'Grund', 'wert', v_warum, 'offen', false)) end)
    returning id into v_info;
    perform public.question_notify(x.asked_by, 'frage_info', (select y from public.ticket_questions y where y.id = v_info), v_who, '');
  end loop;
  -- falls die eigene Zeile übersprungen wurde: trotzdem zurück auf „in Arbeit“
  update public.ticket_questions set status = 'in_arbeit', plan = null, earlier_text = null, updated_at = now()
   where id = q.id and status = 'neu_planen';
end;
$$;

-- 2-14 (T14): „Geht nicht früher“, nur mit Grund – der alte Tag bleibt, Info an die Geschäftsführung
create or replace function public.task_not_earlier(p_id uuid, p_reason text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_info uuid;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_to <> v_who or q.status <> 'neu_planen' then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'reason required';
  end if;
  update public.ticket_questions set status = 'in_arbeit', plan = null, earlier_text = null, updated_at = now() where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, reason)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'geht_nicht_frueher', left(trim(p_reason), 500));
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts)
  values (q.ticket_id, v_who, q.asked_by, auth.uid(), 'info', 'ungelesen',
          left(q.title || ': bleibt ' || case when q.due_at is null then '' else 'bis ' || public.de_until((q.due_at at time zone 'Europe/Berlin')::date) end, 200),
          'Früher geht es nicht.', '', '[]'::jsonb,
          jsonb_build_array(jsonb_build_object('name', 'Grund', 'wert', left(trim(p_reason), 300), 'offen', false)))
  returning id into v_info;
  perform public.question_notify(q.asked_by, 'frage_info', (select y from public.ticket_questions y where y.id = v_info), v_who, left(trim(p_reason), 200));
end;
$$;

revoke all on function public.task_make_plan(uuid) from public, anon, authenticated;
revoke all on function public.plus_working_days(date, int) from public, anon;
grant execute on function public.plus_working_days(date, int) to authenticated, service_role;
revoke all on function public.task_important(uuid, boolean, uuid) from public, anon;
grant execute on function public.task_important(uuid, boolean, uuid) to authenticated;
revoke all on function public.task_earlier(uuid, text, uuid) from public, anon;
grant execute on function public.task_earlier(uuid, text, uuid) to authenticated;
revoke all on function public.task_plan_apply(uuid, jsonb, uuid) from public, anon;
grant execute on function public.task_plan_apply(uuid, jsonb, uuid) to authenticated;
revoke all on function public.task_not_earlier(uuid, text, uuid) from public, anon;
grant execute on function public.task_not_earlier(uuid, text, uuid) to authenticated;
