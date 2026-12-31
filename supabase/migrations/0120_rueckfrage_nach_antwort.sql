-- 0120 – WICH-26.1: Rückfrage auch nach der Antwort (Caleb 24.12.2026; Vorschlag an die Geschäftsführung folgt, Grundsatz G)
-- Nach einem Ja kommt oft noch etwas zum selben Thema. Bisher ging auf einer erledigten Frage keine Rückfrage mehr.
-- Jetzt: Auf einer erledigten Frage (mit Antwort) oder Info kann jede Seite eine Rückfrage stellen. Die Frage wird wieder
-- „beantwortet“ (die Antwort bleibt), die Rückfrage liegt bei der anderen Seite. Nach der Antwort darauf geht es weiter
-- wie gewohnt (IT & KI: „Gesehen“). Eine erledigte Info: Rückfrage wie A6 (neue Frage „Es geht um …“).
create or replace function public.question_followup(p_question uuid, p_text text, p_as uuid default null, p_choices jsonb default '[]'::jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  n public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_choices jsonb;
  v_to uuid;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  -- since 0120 also on a finished question or info (Caleb 24.12.): the question opens again with the Rückfrage
  if not found or v_who not in (q.asked_by, q.asked_to)
     or (q.status = 'erledigt' and not (q.kind = 'info' or (q.kind = 'frage' and q.answer_kind is not null)))
     or (q.followup_at is not null and (q.kind = 'info' or q.followup_by = v_who)) then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;

  -- A6: Rückfrage zu einer Info → Info ist erledigt, es entsteht eine neue Frage mit „Es geht um …“
  if q.kind = 'info' then
    if q.asked_to <> v_who then
      raise exception 'not allowed';
    end if;
    if q.status <> 'erledigt' then
      update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
      insert into public.ticket_history (ticket_id, question_id, who, acted_by, what) values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
    end if;
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, source_question)
    values (q.ticket_id, v_who, q.asked_by, auth.uid(), 'frage', 'offen', left(v_text, 200), 'Es geht um „' || q.title || '“.', q.id)
    returning * into n;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (n.ticket_id, n.id, v_who, auth.uid(), 'frage', n.title);
    perform public.question_notify(q.asked_by, 'frage_neu', n, v_who, n.short_text);
    return;
  end if;

  -- A4: Rückfrage von IT & KI (der Seite, die gefragt hat) braucht eine bis zwei fertige Antworten
  select coalesce(jsonb_agg(c order by k), '[]'::jsonb) into v_choices
    from (select trim(x) c, k from jsonb_array_elements_text(coalesce(p_choices, '[]'::jsonb)) with ordinality e(x, k) where trim(x) <> '') s;
  if v_who = q.asked_by and jsonb_array_length(v_choices) not between 1 and 2 then
    raise exception 'missing fields';
  end if;
  if v_who = q.asked_to then
    v_choices := '[]'::jsonb;
  end if;

  v_to := case when v_who = q.asked_by then q.asked_to else q.asked_by end;
  -- a Rückfrage of the other side is still open: this one answers it with a counter-question (laptop-1, 3-knoepfe)
  update public.ticket_questions
     set status = case when status = 'erledigt' then 'beantwortet' else status end,
         followup_text = left(v_text, 1000), followup_choices = v_choices, followup_by = v_who, followup_at = now(),
         with_since = now(), reminded = false, updated_at = now()
   where id = q.id
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage', v_text);
  perform public.question_notify(v_to, 'frage_rueckfrage', q, v_who, v_text);
end;
$$;

revoke execute on function public.question_followup(uuid, text, uuid, jsonb) from public, anon;
grant execute on function public.question_followup(uuid, text, uuid, jsonb) to authenticated, service_role;
