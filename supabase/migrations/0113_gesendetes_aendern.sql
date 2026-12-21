-- 0113 – WICH-26.1: Gesendetes ändern, solange nicht geantwortet (Caleb 21.12.2026)
-- Die IT kann eine gesendete Frage, Info oder Bitte noch ändern oder mit einem Ticket verknüpfen,
-- solange die andere Seite nicht geantwortet hat (keine Antwort, keine Rückfrage, nicht gesehen, nicht erledigt).
-- Die andere Seite sieht immer den neuesten Text, es kommt keine neue Meldung. Im Verlauf steht „gesendet_geaendert“.
alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'bitte', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag', 'bitte_erledigt', 'bitte_geht_nicht', 'gesendet_geaendert'));

-- can this person still change what they sent?
create or replace function public.question_editable(q public.ticket_questions, p_who uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select q.asked_by = p_who and q.answer_kind is null and q.followup_at is null
     and q.status in ('offen', 'ungelesen');
$$;
revoke all on function public.question_editable(public.ticket_questions, uuid) from public, anon;
grant execute on function public.question_editable(public.ticket_questions, uuid) to authenticated, service_role;

create or replace function public.question_edit_sent(
  p_id uuid, p_title text, p_short text, p_more text, p_ticket uuid, p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or not public.question_editable(q, v_who) then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  if p_ticket is not null and not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
    raise exception 'not allowed';
  end if;

  update public.ticket_questions
     set title = trim(p_title), short_text = trim(coalesce(p_short, '')), more_context = trim(coalesce(p_more, '')),
         ticket_id = p_ticket, updated_at = now()
   where id = q.id;
  update public.it_purchases set ticket_id = p_ticket where question_id = q.id and p_ticket is not null;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'gesendet_geaendert', q.title, trim(p_title));
  if p_ticket is distinct from q.ticket_id and p_ticket is not null then
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (p_ticket, q.id, v_who, auth.uid(), 'ticket_verknuepft', p_ticket::text);
  end if;
  return q.id;
end;
$$;
revoke all on function public.question_edit_sent(uuid, text, text, text, uuid, uuid) from public, anon;
grant execute on function public.question_edit_sent(uuid, text, text, text, uuid, uuid) to authenticated, service_role;
