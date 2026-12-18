-- =====================================================================
-- intern-wich-immobilien – WICH-26.1: "Rückfrage" also after an answer (Caleb 16.12.2026).
-- Until now the person who asked could only tap "Gesehen" on an answer. Now there is "Rückfrage" too:
-- like an info (rule A6), the answered question is closed and a NEW question goes to the person who
-- answered, with "Es geht um: …" and the earlier answer – so it is clear what it refers to and nothing is lost.
--
-- Run:  npx supabase db push --remote   (main folder)
-- Needs 0001–0098.
-- =====================================================================

create or replace function public.question_followup(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  n public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_about text;
  v_to uuid;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;

  -- an info (recipient) or an answered question (asker): close it, open a new question to the other side
  if (q.kind = 'info' and q.asked_to = v_who and q.status = 'offen')
     or (q.kind <> 'info' and q.asked_by = v_who and q.status = 'beantwortet') then
    v_to := case when q.kind = 'info' then q.asked_by else q.asked_to end;
    v_about := 'Es geht um: ' || q.title
      || case when q.kind <> 'info' and q.answer_kind is not null then
           ' – Antwort: ' || case q.answer_kind when 'ja' then 'Ja' when 'ja_zusatz' then 'Ja, mit Zusatz' when 'nein' then 'Nein' else coalesce(q.answer_text, '') end
           || case when q.answer_kind in ('ja_zusatz', 'nein') then ' (' || q.answer_text || ')' else '' end
         else '' end;
    update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what) values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, title, short_text, source_question)
    values (q.ticket_id, v_who, v_to, auth.uid(), 'frage', left(v_text, 200), left(v_about, 2000), q.id)
    returning * into n;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (n.ticket_id, n.id, v_who, auth.uid(), 'frage', n.title);
    perform public.question_notify(v_to, 'frage_neu', n, v_who, v_about);
    return;
  end if;

  -- open question (person asked): follow-up goes back to the person who asked (A3)
  if q.kind = 'info' or q.asked_to <> v_who or q.status <> 'offen' then
    raise exception 'not allowed';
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
revoke execute on function public.question_followup(uuid, text, uuid) from public, anon;
grant execute on function public.question_followup(uuid, text, uuid) to authenticated;
