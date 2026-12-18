-- 0104: "Antwort gesendet, mit Rückgängig" (WICH-26.1, build package screen 1-10).
-- After an answer, the person who answered can take it back for 2 minutes (the app shows the bar for a few seconds).
-- Everything the answer set off is undone too:
--   * the question goes back to how it was (open, or the earlier answer when the answer had been changed)
--   * the purchase goes back to its earlier status
--   * a rule made from a "Ja" to a rule question is removed; a "Soll das ab jetzt immer gelten?" question that came
--     from this answer and is still open is removed
--   * notifications to the other side that are not sent yet are removed; if the phone message already went out,
--     the other side gets "Antwort zurückgenommen"
-- Not possible any more once the other side acted on the answer (booked, asked back, …) – then "Antwort ändern" is the way.

alter table public.ticket_questions add column if not exists undo_state jsonb;
alter table public.ticket_questions add column if not exists undo_until timestamptz;

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig',
  'frage_zurueck'));

-- same as 0102, plus 'frage_zurueck'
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
    when 'frage_zurueck' then 'Antwort zurückgenommen: ' || p_q.title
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

-- remembers the state before each new answer (question_answer stays as it is)
create or replace function public.question_keep_undo()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_setting('wich.undo', true) = '1' then
    return new;  -- the undo itself
  end if;
  if new.answered_at is not null and new.answered_at is distinct from old.answered_at then
    new.undo_state := jsonb_build_object(
      'status', old.status, 'answer_kind', old.answer_kind, 'answer_text', old.answer_text, 'answered_at', old.answered_at,
      'with_since', old.with_since, 'reminded', old.reminded,
      'purchase_status', (select p.status from public.it_purchases p where p.question_id = old.id));
    new.undo_until := now() + interval '2 minutes';
  end if;
  return new;
end;
$$;

drop trigger if exists question_keep_undo on public.ticket_questions;
create trigger question_keep_undo before update on public.ticket_questions
  for each row execute function public.question_keep_undo();

create or replace function public.question_answer_undo(p_question uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  s jsonb;
  v_key text;
  v_sent boolean;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_to <> v_who then
    raise exception 'not allowed';
  end if;
  s := q.undo_state;
  if q.answered_at is null or s is null or q.undo_until is null or q.undo_until < now() then
    raise exception 'undo expired';
  end if;
  -- the other side already acted on the answer → only "Antwort ändern"
  if exists (select 1 from public.ticket_history h
              where h.question_id = q.id and h.at > q.answered_at
                and h.what not in ('antwort', 'antwort_geaendert', 'regel_angelegt')) then
    raise exception 'undo expired';
  end if;

  -- what the answer set off
  delete from public.ticket_rules where source_question = q.id and created_at >= q.answered_at;
  delete from public.ticket_questions x
   where x.source_question = q.id and x.kind = 'regel' and x.status = 'offen' and x.created_at >= q.answered_at;
  delete from public.notifications n
   where n.user_id = v_who and n.kind = 'frage_neu' and n.created_at >= q.answered_at and n.read_at is null
     and n.title like '%Soll das ab jetzt immer gelten?';
  if s->>'purchase_status' is not null then
    update public.it_purchases set status = s->>'purchase_status', updated_at = now() where question_id = q.id;
  end if;

  -- the other side: not sent yet → gone; already on the phone → say it was taken back
  select exists (select 1 from public.push_messages m
                  where m.question_id = q.id and m.user_id = q.asked_by and m.created_at >= q.answered_at and m.sent_at is not null)
    into v_sent;
  delete from public.push_messages m
   where m.question_id = q.id and m.user_id = q.asked_by and m.created_at >= q.answered_at and m.sent_at is null;
  select t.key into v_key from public.it_tickets t where t.id = q.ticket_id;
  delete from public.notifications n
   where n.user_id = q.asked_by and n.kind in ('frage_antwort', 'frage_rueckgaengig') and n.created_at >= q.answered_at
     and n.title = coalesce(v_key || ' ', '') || q.title;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'antwort_zurueckgenommen',
          q.answer_kind || coalesce(': ' || q.answer_text, ''), s->>'answer_kind');

  perform set_config('wich.undo', '1', true);
  update public.ticket_questions
     set status = s->>'status',
         answer_kind = s->>'answer_kind',
         answer_text = s->>'answer_text',
         answered_at = (s->>'answered_at')::timestamptz,
         with_since = (s->>'with_since')::timestamptz,
         reminded = coalesce((s->>'reminded')::boolean, false),
         undo_state = null, undo_until = null, updated_at = now()
   where id = q.id
  returning * into q;
  -- the reminder trigger resets "reminded" when the status changes; exactly one reminder (M2) → keep it if it was already sent
  if coalesce((s->>'reminded')::boolean, false) then
    update public.ticket_questions set reminded = true where id = q.id returning * into q;
  end if;
  perform set_config('wich.undo', '', true);

  if v_sent then
    perform public.question_notify(q.asked_by, 'frage_zurueck', q, v_who, 'Die Antwort wurde zurückgenommen.');
  end if;
end;
$$;

revoke execute on function public.question_answer_undo(uuid, uuid) from public, anon;
grant execute on function public.question_answer_undo(uuid, uuid) to authenticated;
revoke execute on function public.question_keep_undo() from public, anon;
