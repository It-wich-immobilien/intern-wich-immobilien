-- =====================================================================
-- intern-wich-immobilien – WICH-26.1: management changes its mind after a purchase was booked
-- (build package: rule A10, case 12; G5).
--   Ja → Nein, not booked yet   → declined, costs nothing (as before)
--   Ja → Nein, already booked   → status "rueckgaengig": with IT & KI, notification "… kündigen / zurückgeben"
--     regular cost  → "Gekündigt melden": runs until the end of the month, info to management
--     one-off       → "Ist zurückgegeben" (no longer counts) or "Geht nicht zurück" (stays), info to management
--   Nein → Ja again while still open → booked again, nothing to undo
--
-- Run:  npx supabase db push --remote   (main folder)
-- Needs 0001–0099.
-- =====================================================================

alter table public.ticket_questions drop constraint if exists ticket_questions_status_check;
alter table public.ticket_questions add constraint ticket_questions_status_check
  check (status in ('offen', 'rueckfrage', 'beantwortet', 'erledigt', 'rueckgaengig'));

alter table public.it_purchases drop constraint if exists it_purchases_status_check;
alter table public.it_purchases add constraint it_purchases_status_check
  check (status in ('offen', 'genehmigt', 'abgelehnt', 'gebucht', 'rueckgaengig', 'gekuendigt', 'zurueckgegeben', 'bleibt'));
alter table public.it_purchases add column if not exists ends_on date;   -- "gekündigt zum"

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig'));

-- what still costs money this month: everything approved or paid, also what is being cancelled
create or replace function public.purchases_month_total(p_user uuid, p_at timestamptz default now())
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount), 0)
    from public.it_purchases
   where created_by = p_user and status in ('genehmigt', 'gebucht', 'rueckgaengig', 'gekuendigt', 'bleibt')
     and date_trunc('month', created_at at time zone 'Europe/Berlin') = date_trunc('month', p_at at time zone 'Europe/Berlin');
$$;

-- the one reminder also for an open undo (M2: "Bitten")
create or replace function public.question_set_remind()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'info' or new.status not in ('offen', 'rueckfrage', 'rueckgaengig') then
    new.remind_at := null;
  elsif tg_op = 'INSERT' or new.with_since is distinct from old.with_since or new.status is distinct from old.status then
    new.remind_at := public.next_working_day_8(new.with_since);
    new.reminded := false;
  end if;
  return new;
end;
$$;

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
       and kind <> 'info' and status in ('offen', 'rueckfrage', 'rueckgaengig')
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
  p public.it_purchases;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.kind = 'info' or q.asked_to <> v_who or q.status not in ('offen', 'beantwortet', 'erledigt', 'rueckgaengig') then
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

  -- purchase question (G1–G3, G5, A10):
  --   yes → approved (a booked one stays booked; an undo that is still open is called off)
  --   no before booking → declined, costs nothing
  --   no after booking → "rückgängig machen": IT & KI cancels (regular) or returns it (one-off)
  select * into p from public.it_purchases where question_id = q.id for update;
  if found then
    if p_kind = 'nein' and p.status in ('gebucht', 'bleibt') then
      update public.it_purchases set status = 'rueckgaengig', updated_at = now() where id = p.id;
      update public.ticket_questions set status = 'rueckgaengig', with_since = now(), updated_at = now() where id = q.id
      returning * into q;
      perform public.question_notify(q.asked_by, 'frage_rueckgaengig', q, v_who,
        p.what || case when p.recurring then ' kündigen' else ' zurückgeben' end || ': ' || coalesce(v_text, ''));
    elsif p_kind = 'nein' then
      update public.it_purchases set status = 'abgelehnt', updated_at = now() where id = p.id;
    elsif p.status = 'rueckgaengig' then
      update public.it_purchases set status = 'gebucht', updated_at = now() where id = p.id;
    elsif p.status in ('offen', 'abgelehnt') then
      update public.it_purchases set status = 'genehmigt', updated_at = now() where id = p.id;
    end if;
  end if;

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


-- IT & KI reports how the undo went: gekuendigt (regular) · zurueckgegeben / bleibt (one-off)
create or replace function public.purchase_undo(p_purchase uuid, p_result text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  p public.it_purchases;
  q public.ticket_questions;
  v_end date;
  v_title text;
  v_months text[] := array['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
begin
  select * into p from public.it_purchases where id = p_purchase for update;
  if not found or p.created_by <> v_who or p.status <> 'rueckgaengig' then
    raise exception 'not allowed';
  end if;
  if not ((p.recurring and p_result = 'gekuendigt') or (not p.recurring and p_result in ('zurueckgegeben', 'bleibt'))) then
    raise exception 'invalid answer';
  end if;
  select * into q from public.ticket_questions where id = p.question_id for update;
  if p_result = 'gekuendigt' then
    v_end := (date_trunc('month', now() at time zone 'Europe/Berlin') + interval '1 month - 1 day')::date;
    v_title := p.what || ': gekündigt zum ' || extract(day from v_end)::int || '. ' || v_months[extract(month from v_end)::int];
  elsif p_result = 'zurueckgegeben' then
    v_title := p.what || ': ist zurückgegeben';
  else
    v_title := p.what || ': geht nicht zurück';
  end if;
  update public.it_purchases set status = p_result, ends_on = v_end, updated_at = now() where id = p.id;
  update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p.ticket_id, q.id, v_who, auth.uid(), 'kauf_' || p_result, v_title);
  perform public.question_inform(p.ticket_id, q.asked_to, v_title,
    case p_result when 'gekuendigt' then 'Kostet bis Monatsende weiter, danach nicht mehr.'
                  when 'zurueckgegeben' then 'Das Geld kommt zurück; der Kauf zählt nicht mehr.'
                  else 'Der Kauf bleibt; die Kosten zählen weiter.' end,
    '', p_as);
end;
$$;
revoke execute on function public.purchase_undo(uuid, text, uuid) from public, anon;
grant execute on function public.purchase_undo(uuid, text, uuid) to authenticated;
revoke execute on function public.question_answer(uuid, text, text, uuid) from public, anon;
grant execute on function public.question_answer(uuid, text, text, uuid) to authenticated;
