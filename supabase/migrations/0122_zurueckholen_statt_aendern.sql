-- 0122 – WICH-26.1: "Rückgängig" nach dem Senden statt "Gesendetes ändern" (Niclas 24.12., Regel Z7)
-- Niclas: Nein zu "Gesendetes ändern". Solange die andere Seite nichts getan hat, holt man das Gesendete zurück
-- und sendet es neu. So sieht niemand einen Text, der sich still geändert hat.
-- 1. question_edit_sent / question_editable (0113) fallen weg.
-- 2. question_withdraw: der Absender holt das Gesendete zurück, solange die andere Seite nichts getan hat.
--    Es ist dann so, als wäre es nie gesendet worden: die Frage/Info/Bitte/Aufgabe, ihr Verlauf, eine Meldung,
--    die noch nicht aufs Handy ging, und ein gemeldeter Kauf fallen weg. Ein Ticket, das nur für diese Aufgabe
--    angelegt wurde, wird gelöscht markiert (deleted_at), nicht gelöscht. Hing es an einem vorhandenen Ticket,
--    bleibt dort im Verlauf „zurückgeholt“ stehen.

drop function if exists public.question_edit_sent(uuid, text, text, text, uuid, uuid);
drop function if exists public.question_editable(public.ticket_questions, uuid);

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'bitte', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag', 'bitte_erledigt', 'bitte_geht_nicht', 'gesendet_geaendert',
  'aufgabe', 'tag_zugesagt', 'neuer_tag', 'verstrichen', 'fertig', 'freigegeben', 'zurueckgegeben', 'wichtig', 'zurueckgeholt'));

create or replace function public.question_withdraw(p_question uuid, p_as uuid default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_own_ticket boolean := false;
  v_sent boolean;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.asked_by <> v_who or q.kind not in ('frage', 'info', 'bitte', 'aufgabe') then
    raise exception 'not allowed';
  end if;
  -- Z7: only as long as the other side has done nothing
  if q.status not in ('offen', 'ungelesen', 'wartet_auf_tag') or q.answered_at is not null or q.followup_at is not null
     or q.due_at is not null
     or exists (select 1 from public.ticket_history h where h.question_id = q.id and h.who = q.asked_to) then
    raise exception 'withdraw expired';
  end if;

  -- a ticket made only for this task (task_create) goes with it
  if q.kind = 'aufgabe' and q.ticket_id is not null then
    select not exists (select 1 from public.ticket_questions o where o.ticket_id = q.ticket_id and o.id <> q.id)
       and t.created_by = q.asked_by and t.created_at >= q.created_at - interval '1 minute'
      into v_own_ticket
      from public.it_tickets t where t.id = q.ticket_id;
  end if;

  v_sent := public.question_unsend(q, q.asked_to, q.created_at);
  delete from public.it_purchases where question_id = q.id;

  if q.ticket_id is not null and not coalesce(v_own_ticket, false) then
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value)
    values (q.ticket_id, null, v_who, auth.uid(), 'zurueckgeholt', q.title);
  end if;
  if coalesce(v_own_ticket, false) then
    update public.it_tickets set deleted_at = now(), updated_at = now() where id = q.ticket_id;
  end if;

  -- the phone already showed it: tell the other side in one line that it was taken back
  if v_sent then
    insert into public.notifications (user_id, kind, ticket_id, title, actor)
    values (q.asked_to, 'frage_zurueck', case when coalesce(v_own_ticket, false) then null else q.ticket_id end, q.title, v_who);
    insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
    values (q.asked_to, null, null, left(q.title, 120), 'Zurückgeholt.', '/bei-mir');
  end if;

  delete from public.ticket_questions where id = q.id;
  return q.more_context;
end;
$$;
revoke all on function public.question_withdraw(uuid, uuid) from public, anon;
grant execute on function public.question_withdraw(uuid, uuid) to authenticated;
