-- 0105 (WICH-26.1, Caleb 16.12.): after a Rückfrage the sender was stuck until the other side answered.
--   * Rückfrage take back (2 minutes, like answers in 0104):
--       a) Rückfrage to an open question → the question is open again, as before
--       b) Rückfrage after an answer / to an info (0099 made a new question) → the new question goes away if untouched,
--          the old one is back as it was
--   * Nachtrag: either side can add a note to an item that is not done. It does NOT change who is on it (rule Z1);
--     the other side gets a message. Shown in the conversation inside the item.

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig',
  'frage_zurueck', 'frage_nachtrag'));

-- same as 0104, plus 'frage_nachtrag'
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
    when 'frage_rueckgaengig' then 'Rückgängig machen: ' || p_q.title
    when 'frage_zurueck' then 'Zurückgenommen: ' || p_q.title
    when 'frage_nachtrag' then 'Nachtrag: ' || p_q.title
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, coalesce(v_key || ' ', '') || p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120), left(coalesce(v_key || ' · ', '') || coalesce(p_body, ''), 240),
          '/bei-mir#f-' || p_q.id);
end;
$$;

-- 0104 + remember the state before a Rückfrage to an open question
create or replace function public.question_keep_undo()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_setting('wich.undo', true) = '1' then
    return new;
  end if;
  if (new.answered_at is not null and new.answered_at is distinct from old.answered_at)
     or (new.followup_at is not null and new.followup_at is distinct from old.followup_at) then
    new.undo_state := jsonb_build_object(
      'status', old.status, 'answer_kind', old.answer_kind, 'answer_text', old.answer_text, 'answered_at', old.answered_at,
      'followup_text', old.followup_text, 'followup_at', old.followup_at,
      'with_since', old.with_since, 'reminded', old.reminded,
      'purchase_status', (select p.status from public.it_purchases p where p.question_id = old.id));
    new.undo_until := now() + interval '2 minutes';
  end if;
  return new;
end;
$$;

-- messages to p_user about p_q since p_since: unsent ones go away; returns true when one had already reached the phone
create or replace function public.question_unsend(p_q public.ticket_questions, p_user uuid, p_since timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_key text;
  v_sent boolean;
begin
  select exists (select 1 from public.push_messages m
                  where m.question_id = p_q.id and m.user_id = p_user and m.created_at >= p_since and m.sent_at is not null)
    into v_sent;
  delete from public.push_messages m
   where m.question_id = p_q.id and m.user_id = p_user and m.created_at >= p_since and m.sent_at is null;
  select t.key into v_key from public.it_tickets t where t.id = p_q.ticket_id;
  delete from public.notifications n
   where n.user_id = p_user and n.kind like 'frage_%' and n.created_at >= p_since
     and n.title = coalesce(v_key || ' ', '') || p_q.title;
  return v_sent;
end;
$$;

create or replace function public.question_followup_undo(p_question uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  n public.ticket_questions;
  s jsonb;
  v_sent boolean;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found then
    raise exception 'not allowed';
  end if;

  -- a) Rückfrage to an open question (the person asked wrote it)
  if q.status = 'rueckfrage' and q.asked_to = v_who then
    s := q.undo_state;
    if s is null or q.undo_until is null or q.undo_until < now() or q.followup_at is null
       or exists (select 1 from public.ticket_history h where h.question_id = q.id and h.at > q.followup_at and h.what <> 'rueckfrage') then
      raise exception 'undo expired';
    end if;
    v_sent := public.question_unsend(q, q.asked_by, q.followup_at);
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value)
    values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage_zurueckgenommen', q.followup_text);
    perform set_config('wich.undo', '1', true);
    update public.ticket_questions
       set status = s->>'status', followup_text = s->>'followup_text', followup_at = (s->>'followup_at')::timestamptz,
           with_since = (s->>'with_since')::timestamptz, undo_state = null, undo_until = null, updated_at = now()
     where id = q.id
    returning * into q;
    if coalesce((s->>'reminded')::boolean, false) then
      update public.ticket_questions set reminded = true where id = q.id returning * into q;
    end if;
    perform set_config('wich.undo', '', true);
    if v_sent then
      perform public.question_notify(q.asked_by, 'frage_zurueck', q, v_who, 'Die Rückfrage wurde zurückgenommen.');
    end if;
    return;
  end if;

  -- b) Rückfrage after an answer / to an info: 0099 closed this one and opened a new question
  select * into n from public.ticket_questions x
   where x.source_question = q.id and x.kind = 'frage' and x.asked_by = v_who
   order by x.created_at desc limit 1
   for update;
  if not found or n.status <> 'offen' or n.created_at < now() - interval '2 minutes'
     or exists (select 1 from public.ticket_history h where h.question_id = n.id and h.what <> 'frage') then
    raise exception 'undo expired';
  end if;
  v_sent := exists (select 1 from public.push_messages m where m.question_id = n.id and m.sent_at is not null);
  delete from public.notifications x
   where x.user_id = n.asked_to and x.kind = 'frage_neu' and x.created_at >= n.created_at
     and x.title = coalesce((select t.key || ' ' from public.it_tickets t where t.id = n.ticket_id), '') || n.title;
  delete from public.ticket_questions where id = n.id;   -- its history and messages go with it
  delete from public.ticket_history h
   where h.question_id = q.id and h.what = 'gesehen' and h.who = v_who and h.at >= n.created_at - interval '5 seconds';
  update public.ticket_questions
     set status = case when q.kind = 'info' then 'offen' else 'beantwortet' end, updated_at = now()
   where id = q.id
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage_zurueckgenommen', n.title);
  if v_sent then
    perform public.question_notify(n.asked_to, 'frage_zurueck', q, v_who, 'Die Rückfrage wurde zurückgenommen.');
  end if;
end;
$$;

-- Nachtrag: add a note without changing who is on it (Z1 stays)
create or replace function public.question_note(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  select * into q from public.ticket_questions where id = p_question;
  if not found or v_who not in (q.asked_by, q.asked_to) or q.status = 'erledigt' then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'nachtrag', left(v_text, 2000));
  update public.ticket_questions set updated_at = now() where id = q.id;
  perform public.question_notify(case when v_who = q.asked_by then q.asked_to else q.asked_by end, 'frage_nachtrag', q, v_who, v_text);
end;
$$;

revoke execute on function public.question_unsend(public.ticket_questions, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.question_followup_undo(uuid, uuid) from public, anon;
revoke execute on function public.question_note(uuid, text, uuid) from public, anon;
grant execute on function public.question_followup_undo(uuid, uuid), public.question_note(uuid, text, uuid) to authenticated;

-- "Ist gekauft" (screen 1-20, case 3 step 4): booking also closes the question (status erledigt, with nobody)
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
  update public.ticket_questions set status = 'erledigt', updated_at = now()
   where id = p.question_id and status = 'beantwortet';
end;
$$;
