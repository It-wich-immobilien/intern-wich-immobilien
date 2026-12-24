-- 0123 – WICH-26.2 Teil B, Baustein 3: „Klappt es morgen?“, neuer Tag mit Grund, überfällig
-- Baupaket: 2-regeln.md T5 bis T8, 3-knoepfe.md (klapptja, s:tagneu), Bildschirme 2-11 bis 2-13 und 2-23.
-- T5: Am Arbeitstag vor dem Termin um 9 Uhr fragt das System IT & KI „Klappt es morgen?“ (bei Eiligem eine Stunde vorher).
-- T6: „Ja, klappt“ – es wird nicht noch einmal gefragt.
-- T7: „Nein, neuer Tag“ oder „Neuer Tag“ nur mit Grund. Info an die Geschäftsführung mit altem Tag, neuem Tag und Grund.
--     erster_tag (first_due) bleibt stehen.
-- T8: Der Tag ist vorbei, nichts gemeldet: am nächsten Arbeitstag um 8 Uhr Status „ueberfaellig“, Info an die
--     Geschäftsführung, IT & KI nennt bis 12 Uhr Grund und neuen Tag. Bei Eiligem sofort, mit einer Stunde Zeit.
--     Das zählt als verstrichen (verlauf „verstrichen“, für Schritt 4).
-- Der Ablauf läuft im vorhandenen 5-Minuten-Lauf (/api/cron) über task_tick().

-- ---------- Was die Aufgabe dafür braucht ----------
-- check_state: null = noch nicht gefragt · gefragt · ja (T6) · entfaellt (zugesagt erst nach der Fragezeit)
alter table public.ticket_questions add column if not exists check_state text
  check (check_state in ('gefragt', 'ja', 'entfaellt'));
alter table public.ticket_questions add column if not exists reply_by timestamptz;   -- T8: Antwort bis (12 Uhr, bei Eiligem eine Stunde)

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'bitte', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag', 'bitte_erledigt', 'bitte_geht_nicht', 'gesendet_geaendert',
  'aufgabe', 'tag_zugesagt', 'neuer_tag', 'verstrichen', 'fertig', 'freigegeben', 'zurueckgegeben', 'wichtig', 'zurueckgeholt',
  'klappt_gefragt', 'klappt'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig',
  'frage_zurueck', 'frage_nachtrag', 'frage_klappt', 'frage_ueberfaellig'));

-- ---------- Meldung: „Klappt es morgen?“ und „Überfällig“ ----------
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
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120),
          left(case when p_kind = 'frage_klappt' then '' else coalesce(p_body, '') end, 240), '/bei-mir?f=' || p_q.id);
end;
$$;

-- ---------- Tag kurz, wie auf den Bildschirmen: „morgen“, „Dienstag“, „8. Januar“ ----------
create or replace function public.de_until(p_day date)
returns text
language sql stable
as $$
  select case
    when p_day = (now() at time zone 'Europe/Berlin')::date then 'heute'
    when p_day = (now() at time zone 'Europe/Berlin')::date + 1 then 'morgen'
    when p_day < (now() at time zone 'Europe/Berlin')::date + 7 then split_part(public.de_day(p_day), ',', 1)
    else extract(day from p_day)::int || '. '
         || (array['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'])[extract(month from p_day)::int]
  end;
$$;

-- „18. Dezember“, bei Eiligem „18. Dezember, 15 Uhr“
create or replace function public.task_when(p_due timestamptz, p_urgent boolean)
returns text
language sql stable
as $$
  select extract(day from (p_due at time zone 'Europe/Berlin'))::int || '. '
         || (array['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'])[extract(month from (p_due at time zone 'Europe/Berlin'))::int]
         || case when p_urgent then ', ' || to_char(p_due at time zone 'Europe/Berlin', 'FMHH24') || ' Uhr' else '' end;
$$;

-- T5: wann „Klappt es morgen?“ gefragt wird
create or replace function public.task_check_at(p_due timestamptz, p_urgent boolean)
returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  d date;
begin
  if p_due is null then
    return null;
  end if;
  if p_urgent then
    return p_due - interval '1 hour';
  end if;
  d := (p_due at time zone 'Europe/Berlin')::date - 1;
  while not public.is_working_day(d) loop
    d := d - 1;
  end loop;
  return (d + time '09:00') at time zone 'Europe/Berlin';
end;
$$;

-- ---------- 2-05 bis 2-07: Tag zusagen – wie 0117, dazu: liegt die Fragezeit schon zurück, entfällt die Frage ----------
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
     set status = 'in_arbeit', due_at = p_due, first_due = coalesce(first_due, v_day), reply_by = null,
         check_state = case when public.task_check_at(p_due, q.urgent_reason is not null) <= now() then 'entfaellt' end,
         updated_at = now()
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

-- ---------- 2-11: „Ja, klappt“ (T6) ----------
create or replace function public.task_klappt(p_id uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_to <> v_who or q.status <> 'in_arbeit' or q.check_state is distinct from 'gefragt' then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions set check_state = 'ja', updated_at = now() where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'klappt');
end;
$$;

-- ---------- 2-12 / 2-13: neuer Tag mit Grund (T7) ----------
-- Geht bei „in Arbeit“ (auch nach „Klappt es morgen?“) und bei „überfällig“. erster_tag bleibt stehen.
create or replace function public.task_new_day(p_id uuid, p_due timestamptz, p_reason text, p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_day date := (p_due at time zone 'Europe/Berlin')::date;
  v_urgent boolean;
  v_info uuid;
  v_head text;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_to <> v_who or q.status not in ('in_arbeit', 'ueberfaellig') then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'reason required';
  end if;
  v_urgent := q.urgent_reason is not null;
  if p_due is null or v_day < (now() at time zone 'Europe/Berlin')::date or not public.is_working_day(v_day)
     or (v_urgent and p_due <= now()) or p_due = q.due_at then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions
     set status = 'in_arbeit', due_at = p_due, reply_by = null,
         check_state = case when public.task_check_at(p_due, v_urgent) <= now() then 'entfaellt' end,
         updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value, reason)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'neuer_tag',
          to_char(q.due_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), to_char(p_due, 'YYYY-MM-DD"T"HH24:MI:SSOF'), left(trim(p_reason), 500));
  -- 2-23: Info an die Geschäftsführung mit altem Tag, neuem Tag und Grund
  v_head := q.title || ': jetzt bis ' || public.de_until(v_day)
            || case when v_urgent then ' ' || to_char(p_due at time zone 'Europe/Berlin', 'FMHH24') || ' Uhr' else '' end;
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts)
  values (q.ticket_id, v_who, q.asked_by, auth.uid(), 'info', 'ungelesen', left(v_head, 200),
          case when q.due_at is null then '' else 'Vorher war es der ' || public.task_when(q.due_at, v_urgent) || '.' end, '', '[]'::jsonb,
          jsonb_build_array(jsonb_build_object('name', 'Grund', 'wert', left(trim(p_reason), 300), 'offen', false)))
  returning id into v_info;
  perform public.question_notify(q.asked_by, 'frage_info', (select x from public.ticket_questions x where x.id = v_info), v_who,
                                 left(trim(p_reason), 200));
  return q.id;
end;
$$;

-- ---------- Der 5-Minuten-Lauf: T8 (überfällig), dann T5 (Klappt es morgen?) ----------
create or replace function public.task_tick()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  q public.ticket_questions;
  v_urgent boolean;
  v_info uuid;
  n_late int := 0;
  n_ask int := 0;
begin
  -- T8: Tag vorbei, nichts gemeldet
  for q in
    select * from public.ticket_questions
     where kind = 'aufgabe' and status = 'in_arbeit' and due_at is not null
       and now() >= case when urgent_reason is not null then due_at else public.next_working_day_8(due_at) end
     order by due_at
     for update skip locked
  loop
    v_urgent := q.urgent_reason is not null;
    update public.ticket_questions
       set status = 'ueberfaellig', check_state = null,
           reply_by = case when v_urgent then now() + interval '1 hour'
                           else ((now() at time zone 'Europe/Berlin')::date + time '12:00') at time zone 'Europe/Berlin' end,
           updated_at = now()
     where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value)
    values (q.ticket_id, q.id, null, null, 'verstrichen', to_char(q.due_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'));
    -- Info an die Geschäftsführung
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts)
    values (q.ticket_id, q.asked_to, q.asked_by, null, 'info', 'ungelesen', left(q.title || ': Der Tag ist vorbei', 200),
            'Zugesagt war der ' || public.task_when(q.due_at, v_urgent) || '. IT & KI nennt '
              || case when v_urgent then 'in einer Stunde Grund und neue Zeit.' else 'bis 12 Uhr Grund und neuen Tag.' end,
            '', '[]'::jsonb, '[]'::jsonb)
    returning id into v_info;
    perform public.question_notify(q.asked_by, 'frage_info', (select x from public.ticket_questions x where x.id = v_info), null,
                                   'IT & KI nennt ' || case when v_urgent then 'in einer Stunde' else 'bis 12 Uhr' end || ' Grund und neuen Tag.');
    -- und an IT & KI
    perform public.question_notify(q.asked_to, 'frage_ueberfaellig', q, null,
                                   'Antwort ' || case when v_urgent then 'in einer Stunde.' else 'bis 12 Uhr.' end);
    n_late := n_late + 1;
  end loop;

  -- T5: „Klappt es morgen?“ – einmal, ab der Fragezeit, solange der Tag noch kommt
  for q in
    select * from public.ticket_questions
     where kind = 'aufgabe' and status = 'in_arbeit' and due_at is not null and due_at > now() and check_state is null
       and now() >= public.task_check_at(due_at, urgent_reason is not null)
     order by due_at
     for update skip locked
  loop
    update public.ticket_questions set check_state = 'gefragt', updated_at = now() where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, what, new_value)
    values (q.ticket_id, q.id, 'klappt_gefragt', 'an ' || q.asked_to);
    perform public.question_notify(q.asked_to, 'frage_klappt', q, null,
      case when q.urgent_reason is not null then 'Klappt es bis ' || to_char(q.due_at at time zone 'Europe/Berlin', 'FMHH24') || ' Uhr?'
           when (q.due_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date + 1 then 'Klappt es morgen?'
           else 'Klappt es am ' || case when (q.due_at at time zone 'Europe/Berlin')::date < (now() at time zone 'Europe/Berlin')::date + 7
                                         then public.de_until((q.due_at at time zone 'Europe/Berlin')::date)
                                         else public.task_when(q.due_at, false) end || '?' end);
    n_ask := n_ask + 1;
  end loop;
  return jsonb_build_object('ueberfaellig', n_late, 'gefragt', n_ask);
end;
$$;

-- Zugesagte Aufgaben, deren Fragezeit schon vorbei ist, werden nicht nachträglich gefragt
update public.ticket_questions
   set check_state = 'entfaellt'
 where kind = 'aufgabe' and status = 'in_arbeit' and check_state is null and due_at is not null
   and public.task_check_at(due_at, urgent_reason is not null) <= now() and due_at > now();

revoke all on function public.task_klappt(uuid, uuid) from public, anon;
grant execute on function public.task_klappt(uuid, uuid) to authenticated;
revoke all on function public.task_new_day(uuid, timestamptz, text, uuid) from public, anon;
grant execute on function public.task_new_day(uuid, timestamptz, text, uuid) to authenticated;
revoke all on function public.task_tick() from public, anon, authenticated;
grant execute on function public.task_tick() to service_role;
revoke all on function public.task_check_at(timestamptz, boolean) from public, anon;
grant execute on function public.task_check_at(timestamptz, boolean), public.de_until(date), public.task_when(timestamptz, boolean) to authenticated, service_role;
