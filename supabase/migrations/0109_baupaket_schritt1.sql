-- 0109 (WICH-26.1, E-Mail 7 von Niclas, 17.12.): Fragen, Infos und Bitten genau nach dem Baupaket (1-speichern.md).
--   * Art:    frage · info · bitte            (die alte Art „regel“ gibt es nicht mehr: 1-16 ist ein Bildschirm, kein Ticket)
--   * Status: Frage offen → beantwortet → erledigt, nach geänderter Antwort rueckgaengig_machen
--             Info  ungelesen → erledigt
--             Bitte offen → erledigt
--   * Rückfrage ist kein Status mehr, sondern hängt am Ticket (followup_*). Solange sie offen ist, liegt das Ticket
--     bei der anderen Seite (A3). Rückfrage von IT & KI braucht eine bis zwei fertige Antworten (A4).
--   * „Wer ist dran“ als eine Funktion nach der Tabelle in 1-speichern.md (question_with).
--   * „Es geht um …“ statt Ticket-Auswahl: ticket_id bleibt als Bezug (gesetzt nur von der Ticket-Seite aus).
--   * Käufe: Kurztext ohne Regel-Satz, kein Vorschlag „Kaufen“; Info bis 50 € mit „Im <Monat>: … von 200 €“ (1-12).
--   * Regeln wie 1-22: die zwei festen Regeln als Zeilen „Vom 15. Dezember“; Text der Grenzen-Regel ändert die Grenzen.
-- Vorhandene Einträge bleiben erhalten, sie bekommen nur die neuen Status-Namen.

-- ---------- Spalten und Status ----------
alter table public.ticket_questions add column if not exists followup_by uuid references public.profiles (id) on delete set null;
alter table public.ticket_questions add column if not exists followup_choices jsonb not null default '[]'::jsonb;
-- die letzte Antwort auf eine Rückfrage, als Karte „… antwortet … Gefragt war: …“ (Vorführung, neukarte)
alter table public.ticket_questions add column if not exists followup_last jsonb;

alter table public.ticket_questions drop constraint if exists ticket_questions_status_check;
alter table public.ticket_questions drop constraint if exists ticket_questions_kind_check;

-- alte Werte umschreiben (nichts wird gelöscht)
update public.ticket_questions set followup_by = asked_to where status = 'rueckfrage' and followup_by is null;
update public.ticket_questions set status = 'offen' where status = 'rueckfrage';
update public.ticket_questions set status = 'rueckgaengig_machen' where status = 'rueckgaengig';
update public.ticket_questions set status = 'ungelesen' where kind = 'info' and status = 'offen';
-- offene „Soll das ab jetzt immer gelten?“-Fragen gibt es so nicht mehr (1-16 ist ein Bildschirm)
update public.ticket_questions set status = 'erledigt' where kind = 'regel' and status <> 'erledigt';
update public.ticket_questions set kind = 'frage' where kind = 'regel';

alter table public.ticket_questions add constraint ticket_questions_status_check
  check (status in ('offen', 'beantwortet', 'erledigt', 'rueckgaengig_machen', 'ungelesen'));
alter table public.ticket_questions add constraint ticket_questions_kind_check
  check (kind in ('frage', 'info', 'bitte'));
alter table public.ticket_questions add constraint ticket_questions_kind_status_check check (
  (kind = 'frage' and status in ('offen', 'beantwortet', 'erledigt', 'rueckgaengig_machen'))
  or (kind = 'info' and status in ('ungelesen', 'erledigt'))
  or (kind = 'bitte' and status in ('offen', 'erledigt')));
alter table public.ticket_questions alter column status drop default;

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'bitte', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft',
  'antwort_zurueckgenommen', 'rueckfrage_zurueckgenommen', 'nachtrag', 'bitte_erledigt', 'bitte_geht_nicht'));

-- ---------- Wer ist dran (1-speichern.md, von oben nach unten, die erste passende Zeile gilt) ----------
create or replace function public.question_with(q public.ticket_questions)
returns uuid
language sql immutable
as $$
  select case
    when q.status = 'erledigt' then null
    when q.followup_at is not null then case when q.followup_by = q.asked_by then q.asked_to else q.asked_by end
    when q.kind = 'info' then q.asked_to
    when q.kind = 'frage' and q.status = 'offen' then q.asked_to
    when q.kind = 'bitte' and q.status = 'offen' then q.asked_to
    else q.asked_by   -- alles andere: IT & KI (in Schritt 1 fragt immer IT & KI)
  end;
$$;

-- ---------- Erinnerung (M2): offene Fragen, Bitten und offene Rückfragen ----------
create or replace function public.question_set_remind()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'erledigt' or not (new.followup_at is not null or (new.kind in ('frage', 'bitte') and new.status = 'offen')) then
    new.remind_at := null;
  elsif tg_op = 'INSERT' or new.with_since is distinct from old.with_since or new.status is distinct from old.status
        or new.followup_at is distinct from old.followup_at then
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
  v_to uuid;
  n int := 0;
begin
  for q in
    select * from public.ticket_questions
     where not reminded and remind_at is not null and remind_at <= now() and status <> 'erledigt'
     order by remind_at
     for update skip locked
  loop
    v_to := public.question_with(q);
    update public.ticket_questions set reminded = true where id = q.id;
    continue when v_to is null;
    insert into public.ticket_history (ticket_id, question_id, what, new_value) values (q.ticket_id, q.id, 'erinnert', 'an ' || v_to);
    perform public.question_notify(v_to, 'frage_erinnerung', q, null,
      coalesce(case when q.followup_at is not null then 'Rückfrage: ' || q.followup_text end, q.short_text));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- Meldung: Bitte heißt Bitte ----------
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
    when 'frage_neu' then case when p_q.kind = 'bitte' then 'Bitte: ' else 'Frage: ' end || p_q.title
    when 'frage_antwort' then 'Antwort: ' || p_q.title
    when 'frage_info' then 'Info: ' || p_q.title
    when 'frage_erinnerung' then 'Erinnerung: ' || p_q.title
    when 'frage_rueckgaengig' then 'Rückgängig machen: ' || p_q.title
    when 'frage_zurueck' then 'Zurückgenommen: ' || p_q.title
    when 'frage_nachtrag' then 'Nachtrag: ' || p_q.title
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120), left(coalesce(p_body, ''), 240), '/bei-mir?f=' || p_q.id);
end;
$$;

-- ---------- Frage oder Bitte stellen ----------
drop function if exists public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid, jsonb);
create or replace function public.question_ask(
  p_ticket uuid, p_to uuid, p_title text, p_short text, p_suggestion text, p_choices jsonb,
  p_more text default '', p_as uuid default null, p_facts jsonb default '[]'::jsonb, p_kind text default 'frage')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_choices jsonb;
  q public.ticket_questions;
begin
  if not public.question_partner(v_who) or not public.question_partner(p_to) or p_to = v_who or p_kind not in ('frage', 'bitte') then
    raise exception 'not allowed';
  end if;
  if p_ticket is not null and not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  select coalesce(jsonb_agg(c order by n), '[]'::jsonb) into v_choices
    from (select distinct on (lower(trim(x))) trim(x) c, n
            from jsonb_array_elements_text(coalesce(p_choices, '[]'::jsonb)) with ordinality e(x, n)
           where trim(x) <> '' order by lower(trim(x)), n) s;
  if jsonb_array_length(v_choices) > 3 then
    raise exception 'too many choices';
  end if;
  if p_kind = 'bitte' then
    v_choices := '[]'::jsonb;
  end if;

  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, suggestion, choices, facts)
  values (p_ticket, v_who, p_to, auth.uid(), p_kind, 'offen', trim(p_title), trim(coalesce(p_short, '')), trim(coalesce(p_more, '')),
          nullif(trim(coalesce(p_suggestion, '')), ''), v_choices, public.question_clean_facts(p_facts))
  returning * into q;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), p_kind, q.title);
  perform public.question_notify(p_to, 'frage_neu', q, v_who, coalesce(q.suggestion, q.short_text));
  return q.id;
end;
$$;

-- ---------- Info ----------
create or replace function public.question_inform(p_ticket uuid, p_to uuid, p_title text, p_short text, p_more text default '', p_as uuid default null, p_facts jsonb default '[]'::jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  if not public.question_partner(v_who) or not public.question_partner(p_to) or p_to = v_who then
    raise exception 'not allowed';
  end if;
  if p_ticket is not null and not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context, facts)
  values (p_ticket, v_who, p_to, auth.uid(), 'info', 'ungelesen', trim(p_title), trim(coalesce(p_short, '')), trim(coalesce(p_more, '')),
          public.question_clean_facts(p_facts))
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'info', q.title);
  perform public.question_notify(p_to, 'frage_info', q, v_who, q.short_text);
  return q.id;
end;
$$;

-- ---------- Antwort (A1, A2, A9, A10). Gibt den Satz für „Soll das ab jetzt immer gelten?“ zurück (1-16), sonst null ----------
drop function if exists public.question_answer(uuid, text, text, uuid);
create or replace function public.question_answer(p_question uuid, p_kind text, p_text text default null, p_as uuid default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_old text;
  p public.it_purchases;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.kind <> 'frage' or q.asked_to <> v_who or q.followup_at is not null then
    raise exception 'not allowed';
  end if;
  if p_kind not in ('ja', 'ja_zusatz', 'nein', 'auswahl') then
    raise exception 'invalid answer';
  end if;
  -- 1-15: beim Ändern ist der Grund freiwillig („Warum? (Muss nicht sein)“)
  if (p_kind in ('ja_zusatz', 'auswahl') or (p_kind = 'nein' and q.answer_kind is null)) and v_text is null then
    raise exception 'reason required';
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

  -- Kauf (G1–G3, G5, A10)
  select * into p from public.it_purchases where question_id = q.id for update;
  if found then
    if p_kind = 'nein' and p.status in ('gebucht', 'bleibt') then
      update public.it_purchases set status = 'rueckgaengig', updated_at = now() where id = p.id;
      update public.ticket_questions set status = 'rueckgaengig_machen', with_since = now(), updated_at = now() where id = q.id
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

  -- G6: Geschäftsführung schreibt „immer“, „ab jetzt“ … → Bildschirm 1-16 fragt sofort, ob es ab jetzt immer gelten soll
  if public.has_role(v_who, 'management') and v_text is not null and position('?' in v_text) = 0
     and v_text ~* '(^|[^[:alpha:]])(immer|ab jetzt|ab sofort|jedes mal|künftig|kuenftig|in zukunft)([^[:alpha:]]|$)' then
    return v_text;
  end if;
  return null;
end;
$$;

-- „Ja, ab jetzt immer“ (immerja) und „Text ändern“ (s:rtext) → Regel; „Nur dieses Mal“ legt nichts an (G6, G7)
create or replace function public.question_rule_from_answer(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  select * into q from public.ticket_questions where id = p_question;
  if not found or q.asked_to <> v_who or not public.has_role(v_who, 'management') or q.answered_at is null then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;
  insert into public.ticket_rules (text, source_question, created_by) values (left(v_text, 1000), q.id, v_who)
  on conflict do nothing;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'regel_angelegt', v_text);
end;
$$;

-- ---------- Rückfrage (A3, A4, A6) ----------
drop function if exists public.question_followup(uuid, text, uuid);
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
  if not found or v_who not in (q.asked_by, q.asked_to) or q.status = 'erledigt' or q.followup_at is not null then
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
    update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what) values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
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
  update public.ticket_questions
     set followup_text = left(v_text, 1000), followup_choices = v_choices, followup_by = v_who, followup_at = now(),
         with_since = now(), reminded = false, updated_at = now()
   where id = q.id
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage', v_text);
  perform public.question_notify(v_to, 'frage_rueckfrage', q, v_who, v_text);
end;
$$;

-- Antwort auf die Rückfrage: als Karte „… antwortet“ im Ticket, die Rückfrage bleibt im Verlauf („Frühere Fragen ansehen“)
create or replace function public.question_followup_answer(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
  v_to uuid;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.followup_at is null or v_who not in (q.asked_by, q.asked_to) or v_who = q.followup_by then
    raise exception 'not allowed';
  end if;
  if v_text is null then
    raise exception 'reason required';
  end if;
  v_to := q.followup_by;
  update public.ticket_questions
     set followup_last = jsonb_build_object('by', v_who, 'text', left(v_text, 1000), 'frage', followup_text),
         followup_text = null, followup_choices = '[]'::jsonb, followup_by = null, followup_at = null,
         with_since = now(), reminded = false, updated_at = now()
   where id = q.id
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage_antwort', v_text);
  perform public.question_notify(v_to, 'frage_antwort', q, v_who, 'Antwort auf deine Rückfrage: ' || v_text);
end;
$$;

-- ---------- Gesehen: Info ungelesen → erledigt, beantwortete Frage → erledigt ----------
create or replace function public.question_seen(p_question uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.followup_at is not null
     or not ((q.kind = 'info' and q.asked_to = v_who and q.status = 'ungelesen')
          or (q.kind = 'frage' and q.asked_by = v_who and q.status = 'beantwortet')) then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions set status = 'erledigt', updated_at = now() where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'gesehen');
end;
$$;

-- ---------- Bitte: Erledigt (mit Zusatz) oder Geht nicht (mit Grund) → erledigt, Info zurück ----------
create or replace function public.question_bitte_done(p_question uuid, p_ok boolean, p_text text default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or q.kind <> 'bitte' or q.status <> 'offen' or q.asked_to <> v_who or q.followup_at is not null then
    raise exception 'not allowed';
  end if;
  if not p_ok and v_text is null then
    raise exception 'reason required';
  end if;
  update public.ticket_questions
     set status = 'erledigt', answer_text = v_text, answered_at = now(), updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), case when p_ok then 'bitte_erledigt' else 'bitte_geht_nicht' end, v_text);
  perform public.question_inform(q.ticket_id, q.asked_by,
    left(q.title, 170) || case when p_ok then ': erledigt' else ': geht nicht' end,
    coalesce(v_text, ''), '', p_as, '[]'::jsonb);
end;
$$;

-- ---------- Rückfrage zurücknehmen (Z7): jetzt ohne Status „rueckfrage“ ----------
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
      'followup_text', old.followup_text, 'followup_at', old.followup_at, 'followup_by', old.followup_by,
      'followup_choices', old.followup_choices, 'facts', old.facts,
      'with_since', old.with_since, 'reminded', old.reminded,
      'purchase_status', (select p.status from public.it_purchases p where p.question_id = old.id));
    new.undo_until := now() + interval '2 minutes';
  end if;
  return new;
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
  v_to uuid;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or v_who not in (q.asked_by, q.asked_to) then
    raise exception 'not allowed';
  end if;

  -- Rückfrage am Ticket, noch nicht beantwortet
  if q.followup_at is not null and q.followup_by = v_who then
    s := q.undo_state;
    if s is null or q.undo_until is null or q.undo_until < now() then
      raise exception 'undo expired';
    end if;
    v_to := case when v_who = q.asked_by then q.asked_to else q.asked_by end;
    v_sent := public.question_unsend(q, v_to, q.followup_at);
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value)
    values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage_zurueckgenommen', q.followup_text);
    perform set_config('wich.undo', '1', true);
    update public.ticket_questions
       set followup_text = null, followup_choices = '[]'::jsonb, followup_by = null, followup_at = null,
           with_since = (s->>'with_since')::timestamptz, undo_state = null, undo_until = null, updated_at = now()
     where id = q.id
    returning * into q;
    if coalesce((s->>'reminded')::boolean, false) then
      update public.ticket_questions set reminded = true where id = q.id returning * into q;
    end if;
    perform set_config('wich.undo', '', true);
    if v_sent then
      perform public.question_notify(v_to, 'frage_zurueck', q, v_who, 'Die Rückfrage wurde zurückgenommen.');
    end if;
    return;
  end if;

  -- A6: Rückfrage zu einer Info hat eine neue Frage gemacht → die neue Frage geht weg, die Info ist wieder ungelesen
  if q.kind <> 'info' or q.asked_to <> v_who then
    raise exception 'undo expired';
  end if;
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
   where x.user_id = n.asked_to and x.kind = 'frage_neu' and x.created_at >= n.created_at and x.title = n.title;
  delete from public.ticket_questions where id = n.id;
  delete from public.ticket_history h
   where h.question_id = q.id and h.what = 'gesehen' and h.who = v_who and h.at >= n.created_at - interval '5 seconds';
  update public.ticket_questions set status = 'ungelesen', updated_at = now() where id = q.id returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'rueckfrage_zurueckgenommen', n.title);
  if v_sent then
    perform public.question_notify(n.asked_to, 'frage_zurueck', q, v_who, 'Die Rückfrage wurde zurückgenommen.');
  end if;
end;
$$;

-- ---------- Antwort zurücknehmen (aus 0104): Regel-Fragen gibt es nicht mehr; Meldungstitel ohne Ticketnummer ----------
create or replace function public.question_answer_undo(p_question uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  s jsonb;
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
  if exists (select 1 from public.ticket_history h
              where h.question_id = q.id and h.at > q.answered_at
                and h.what not in ('antwort', 'antwort_geaendert', 'regel_angelegt')) then
    raise exception 'undo expired';
  end if;

  delete from public.ticket_rules where source_question = q.id and created_at >= q.answered_at;
  if s->>'purchase_status' is not null then
    update public.it_purchases set status = s->>'purchase_status', updated_at = now() where question_id = q.id;
  end if;
  v_sent := public.question_unsend(q, q.asked_by, q.answered_at);

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'antwort_zurueckgenommen',
          q.answer_kind || coalesce(': ' || q.answer_text, ''), s->>'answer_kind');

  perform set_config('wich.undo', '1', true);
  update public.ticket_questions
     set status = s->>'status', answer_kind = s->>'answer_kind', answer_text = s->>'answer_text',
         answered_at = (s->>'answered_at')::timestamptz, with_since = (s->>'with_since')::timestamptz,
         undo_state = null, undo_until = null, updated_at = now()
   where id = q.id
  returning * into q;
  if coalesce((s->>'reminded')::boolean, false) then
    update public.ticket_questions set reminded = true where id = q.id returning * into q;
  end if;
  perform set_config('wich.undo', '', true);
  if v_sent then
    perform public.question_notify(q.asked_by, 'frage_zurueck', q, v_who, 'Die Antwort wurde zurückgenommen.');
  end if;
end;
$$;

-- Meldungen seit p_since an p_user zurückholen (aus 0105, Titel jetzt ohne Ticketnummer)
create or replace function public.question_unsend(p_q public.ticket_questions, p_user uuid, p_since timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_sent boolean;
begin
  select exists (select 1 from public.push_messages m
                  where m.question_id = p_q.id and m.user_id = p_user and m.created_at >= p_since and m.sent_at is not null)
    into v_sent;
  delete from public.push_messages m
   where m.question_id = p_q.id and m.user_id = p_user and m.created_at >= p_since and m.sent_at is null;
  delete from public.notifications n
   where n.user_id = p_user and n.kind like 'frage_%' and n.created_at >= p_since and n.title = p_q.title;
  return v_sent;
end;
$$;

-- ---------- Kauf melden (G1–G3) wie 1-04, 1-12, 1-19 ----------
create or replace function public.purchase_report(p_ticket uuid, p_to uuid, p_what text, p_amount numeric, p_recurring boolean,
                                                  p_why text default '', p_as uuid default null,
                                                  p_title text default null, p_more text default '', p_facts jsonb default '[]'::jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  s public.ticket_settings;
  v_total numeric;
  v_amount numeric := round(p_amount, 2);
  v_eur text;
  v_qid uuid;
  v_rest jsonb;
  v_month text := (array['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'])
                   [extract(month from now() at time zone 'Europe/Berlin')::int];
begin
  if not public.question_partner(v_who) or not public.has_role(p_to, 'management') or p_to = v_who then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_what), '') = '' or v_amount is null or v_amount <= 0 then
    raise exception 'missing fields';
  end if;
  select * into s from public.ticket_settings where id = 1;
  v_total := public.purchases_month_total(v_who);
  v_eur := public.eur_text(v_amount);
  v_rest := coalesce((select jsonb_agg(f) from jsonb_array_elements(coalesce(p_facts, '[]'::jsonb)) f
                       where lower(f->>'name') <> 'kosten'), '[]'::jsonb);

  if not p_recurring and v_amount <= s.single_limit and v_total + v_amount <= s.month_limit then
    -- G1: IT & KI entscheidet allein → Info (1-12: „Im Dezember: 163 € von 200 €“)
    v_qid := public.question_inform(p_ticket, p_to, coalesce(nullif(trim(p_title), ''), trim(p_what) || ' gekauft, ' || v_eur),
      coalesce(p_why, ''), coalesce(p_more, ''), p_as,
      jsonb_build_array(jsonb_build_object('name', 'Im ' || v_month,
        'wert', public.eur_text(v_total + v_amount) || ' von ' || public.eur_text(s.month_limit))) || v_rest);
    insert into public.it_purchases (ticket_id, question_id, what, amount, recurring, decided, status, created_by)
    values (p_ticket, v_qid, trim(p_what), v_amount, false, 'selbst', 'genehmigt', v_who);
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (p_ticket, v_qid, v_who, auth.uid(), 'kauf_gemeldet', trim(p_what) || ' ' || v_eur || ' (selbst)');
    return 'info';
  end if;

  -- G2/G3: Frage mit Kosten (1-04): Kosten zuerst, dann Wo, Kündigung, Wenn nicht
  v_qid := public.question_ask(p_ticket, p_to,
    coalesce(nullif(trim(p_title), ''), trim(p_what) || ' kaufen?'),
    coalesce(p_why, ''), null, '[]'::jsonb, coalesce(p_more, ''), p_as,
    jsonb_build_array(jsonb_build_object('name', 'Kosten', 'wert', v_eur || case when p_recurring then ' im Monat' else ' einmalig' end)) || v_rest);
  insert into public.it_purchases (ticket_id, question_id, what, amount, recurring, decided, status, created_by)
  values (p_ticket, v_qid, trim(p_what), v_amount, coalesce(p_recurring, false), 'gefragt', 'offen', v_who);
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, v_qid, v_who, auth.uid(), 'kauf_gemeldet', trim(p_what) || ' ' || v_eur || ' (Frage)');
  return 'frage';
end;
$$;

-- ---------- Kauf rückgängig (A10) mit neuem Status-Namen ----------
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
  v_info uuid;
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
  v_info := public.question_inform(p.ticket_id, q.asked_to, v_title,
    case p_result when 'gekuendigt' then 'Kostet bis Monatsende weiter, danach nicht mehr.'
                  when 'zurueckgegeben' then 'Das Geld kommt zurück; der Kauf zählt nicht mehr.'
                  else 'Der Kauf bleibt; die Kosten zählen weiter.' end,
    '', p_as,
    jsonb_build_array(jsonb_build_object('name', 'Kosten',
      'wert', public.eur_text(p.amount) || case when p.recurring then ' im Monat' else ' einmalig' end)));
  update public.ticket_questions set source_question = q.id where id = v_info;
end;
$$;

-- ---------- Regeln wie 1-22 ----------
alter table public.ticket_rules add column if not exists key text;
create unique index if not exists ticket_rules_key_uidx on public.ticket_rules (key) where key is not null;
insert into public.ticket_rules (key, text, created_at, updated_at)
values ('grenzen', 'Bis 50 € je Kauf entscheidet IT & KI selbst, höchstens 200 € im Monat.', '2026-12-15 09:00+01', '2026-12-15 09:00+01'),
       ('monatlich', 'Was jeden Monat Geld kostet, ist immer eine Frage.', '2026-12-15 09:00+01', '2026-12-15 09:00+01')
on conflict do nothing;
-- die Grenzen-Regel zeigt die aktuellen Zahlen
update public.ticket_rules r
   set text = 'Bis ' || trim(to_char(s.single_limit, 'FM999990')) || ' € je Kauf entscheidet IT & KI selbst, höchstens '
              || trim(to_char(s.month_limit, 'FM999990')) || ' € im Monat.'
  from public.ticket_settings s
 where r.key = 'grenzen' and s.id = 1;

-- Text der Grenzen-Regel geändert → die ersten zwei Zahlen sind die neuen Grenzen (1-23)
create or replace function public.ticket_rules_limits()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_nums text[];
begin
  if new.key = 'grenzen' and new.text is distinct from old.text then
    select array_agg(m[1]) into v_nums from regexp_matches(new.text, '(\d+(?:[.,]\d+)?)', 'g') m;
    if coalesce(array_length(v_nums, 1), 0) < 2 then
      raise exception 'missing fields';
    end if;
    update public.ticket_settings
       set single_limit = replace(v_nums[1], ',', '.')::numeric, month_limit = replace(v_nums[2], ',', '.')::numeric
     where id = 1;
  end if;
  return new;
end;
$$;
drop trigger if exists ticket_rules_limits on public.ticket_rules;
create trigger ticket_rules_limits before update on public.ticket_rules for each row execute function public.ticket_rules_limits();

revoke execute on function public.question_rule_from_answer(uuid, text, uuid) from public, anon;
revoke execute on function public.question_bitte_done(uuid, boolean, text, uuid) from public, anon;
revoke execute on function public.question_followup(uuid, text, uuid, jsonb) from public, anon;
revoke execute on function public.question_answer(uuid, text, text, uuid) from public, anon;
revoke execute on function public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid, jsonb, text) from public, anon;
grant execute on function public.question_rule_from_answer(uuid, text, uuid), public.question_bitte_done(uuid, boolean, text, uuid),
  public.question_followup(uuid, text, uuid, jsonb), public.question_answer(uuid, text, text, uuid),
  public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid, jsonb, text) to authenticated;
revoke execute on function public.ticket_rules_limits() from public, anon, authenticated;

-- „+ Neue Regel“ (1-22)
create or replace function public.ticket_rule_add(p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  if not public.has_role(v_who, 'management') then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_text), '') = '' then
    raise exception 'reason required';
  end if;
  insert into public.ticket_rules (text, created_by) values (left(trim(p_text), 1000), v_who) on conflict do nothing;
end;
$$;
revoke execute on function public.ticket_rule_add(text, uuid) from public, anon;
grant execute on function public.ticket_rule_add(text, uuid) to authenticated;

-- „Bild dazu“ (1-17): Pfade im Bucket ticket-files unter fragen/<id>/…; gezeigt unter „Mehr Kontext ansehen“
alter table public.ticket_questions add column if not exists images jsonb not null default '[]'::jsonb;
