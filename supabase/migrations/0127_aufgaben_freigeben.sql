-- 0127 – WICH-26.2 Teil B, Baustein 6: „Freigeben“, „Freigeben, mit Zusatz“, „Nicht freigeben“ (F2 bis F5)
-- Baupaket: 2-regeln.md F2–F5, Bildschirme 2-16 (IT zurück mit Stelle), 2-17 bis 2-20; Vorführung 2-logik.js frei/zurueckgeben,
-- 4-bedienen.js fzusatz/fnein („Freigegeben, mit Zusatz.“, „Geht zurück an IT & KI.“).
-- F2: Erledigt, Info an IT & KI.   F3: Der Zusatz wird eine neue Aufgabe (wartet auf Tag); ist er nur ein Dank, bleibt es bei der Info.
-- F4: Grund nötig, bei Bildern auf Wunsch eine Stelle; Status wartet_auf_tag. Kam die Arbeit pünktlich, wird erster_tag geleert,
--     damit der neue Tag zählt; kam sie zu spät, bleibt er stehen.   F5: Es zählt der Tag des Fertigmeldens (done_at).
-- Verlauf (Niclas 26.12.): jede Rückgabe steht mit Grund im Verlauf.

alter table public.ticket_questions add column if not exists return_text text;  -- F4 „Was passt nicht?“ → bei IT „Fehlt noch“
alter table public.ticket_questions add column if not exists return_mark jsonb; -- F4 Stelle: {file, x, y} in Prozent

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig',
  'frage_zurueck', 'frage_nachtrag', 'frage_klappt', 'frage_ueberfaellig', 'frage_wichtig', 'frage_fertig',
  'frage_freigegeben', 'frage_nicht_frei'));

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
    when 'frage_fertig' then p_q.title || ' ist fertig'
    when 'frage_freigegeben' then p_q.title || ' ist freigegeben'
    when 'frage_nicht_frei' then 'Noch nicht freigegeben: ' || p_q.title
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120),
          left(case when p_kind in ('frage_klappt', 'frage_wichtig') then coalesce(p_q.earlier_text, '')
                    when p_kind = 'frage_fertig' then coalesce(p_q.done_text, '')
                    else coalesce(p_body, '') end, 240),
          '/bei-mir?f=' || p_q.id);
end;
$$;

-- 2-17 bis 2-19 (F2, F3): „Freigeben“ (p_extra leer) oder „Freigeben, mit Zusatz“
create or replace function public.task_release(p_id uuid, p_extra text default null, p_as uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_extra text := nullif(trim(coalesce(p_extra, '')), '');
  v_new uuid;
  v_info uuid;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_by <> v_who or q.status <> 'zur_freigabe' then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions
     set status = 'erledigt', answered_at = now(), return_text = null, return_mark = null, updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, reason)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'freigegeben', left(v_extra, 500));
  -- F2: Info an IT & KI
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts)
  values (q.ticket_id, v_who, q.asked_to, auth.uid(), 'info', 'ungelesen',
          left(q.title || ' ist freigegeben' || case when v_extra is not null then ', mit Zusatz' else '' end, 200),
          coalesce(v_extra, ''), '', '[]'::jsonb, '[]'::jsonb)
  returning id into v_info;
  perform public.question_notify(q.asked_to, 'frage_freigegeben', (select x from public.ticket_questions x where x.id = q.id), v_who,
                                 coalesce(v_extra, ''));
  -- F3: der Zusatz wird eine neue Aufgabe – außer er ist nur ein Dank
  if v_extra is not null and v_extra !~* '^(danke|vielen dank|super|toll|klasse|prima|gut|sehr gut|perfekt|top)\M.{0,40}$' then
    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, choices, facts, with_since)
    values (q.ticket_id, v_who, q.asked_to, auth.uid(), 'aufgabe', 'wartet_auf_tag', left(v_extra, 120),
            'Zusatz zur Freigabe von „' || q.title || '“.', v_extra, '[]'::jsonb, '[]'::jsonb, now())
    returning id into v_new;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (q.ticket_id, v_new, v_who, auth.uid(), 'aufgabe', 'Zusatz zur Freigabe');
    perform public.question_notify(q.asked_to, 'frage_neu', (select x from public.ticket_questions x where x.id = v_new), v_who, '');
  end if;
  return v_new;
end;
$$;

-- 2-20 (F4): „Nicht freigeben“ – Grund nötig, auf Wunsch eine Stelle in einem Bild
create or replace function public.task_return(p_id uuid, p_reason text, p_mark jsonb default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_mark jsonb;
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_by <> v_who or q.status <> 'zur_freigabe' then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'reason required';
  end if;
  -- die Stelle nur in einem Bild dieser Aufgabe, x und y in Prozent
  if p_mark is not null and (p_mark ->> 'file') = any (coalesce(q.show_files, '{}'))
     and (p_mark ->> 'x') ~ '^\d{1,3}$' and (p_mark ->> 'y') ~ '^\d{1,3}$' then
    v_mark := jsonb_build_object('file', p_mark ->> 'file', 'x', least((p_mark ->> 'x')::int, 100), 'y', least((p_mark ->> 'y')::int, 100));
  end if;
  update public.ticket_questions
     set status = 'wartet_auf_tag', due_at = null, check_state = null, reply_by = null,
         -- F4: pünktlich (fertig gemeldet bis zum ersten Tag) → erster Tag geleert, damit der neue Tag zählt
         first_due = case when q.first_due is not null and q.done_at is not null
                               and (q.done_at at time zone 'Europe/Berlin')::date <= q.first_due then null else first_due end,
         return_text = left(trim(p_reason), 500), return_mark = v_mark, with_since = now(), updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, reason)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'zurueckgegeben', left(trim(p_reason), 500));
  perform public.question_notify(q.asked_to, 'frage_nicht_frei', (select x from public.ticket_questions x where x.id = q.id), v_who,
                                 left(trim(p_reason), 200));
end;
$$;

revoke all on function public.task_release(uuid, text, uuid) from public, anon;
grant execute on function public.task_release(uuid, text, uuid) to authenticated;
revoke all on function public.task_return(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.task_return(uuid, text, jsonb, uuid) to authenticated;
