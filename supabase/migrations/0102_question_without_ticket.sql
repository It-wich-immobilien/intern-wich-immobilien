-- =====================================================================
-- intern-wich-immobilien – WICH-26.1: a question or info without a ticket, linked later (Caleb 16.12.2026).
-- Until now every question had to belong to a ticket. Now a ticket is optional when asking; the question shows
-- "Noch keinem Ticket zugeordnet" and either side can link it to a ticket later (question_link_ticket).
-- Linking also moves the history lines and a purchase of that question to the ticket.
--
-- Run:  npx supabase db push --remote   (main folder)
-- Needs 0001–0101.
-- =====================================================================

alter table public.ticket_questions alter column ticket_id drop not null;
alter table public.ticket_history   alter column ticket_id drop not null;
alter table public.it_purchases     alter column ticket_id drop not null;

alter table public.ticket_history drop constraint if exists ticket_history_what_check;
alter table public.ticket_history add constraint ticket_history_what_check check (what in (
  'frage', 'info', 'antwort', 'antwort_geaendert', 'rueckfrage', 'rueckfrage_antwort', 'gesehen', 'erinnert', 'wechselt_seite',
  'kauf_gemeldet', 'kauf_gebucht', 'grenzen_geaendert', 'regel_angelegt', 'regel_geaendert',
  'kauf_rueckgaengig', 'kauf_gekuendigt', 'kauf_zurueckgegeben', 'kauf_bleibt', 'ticket_verknuepft'));

-- bell + phone (replaces 0100): works without a ticket key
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
  select p_user, p_kind, p_q.ticket_id, coalesce(v_key || ' ', '') || p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120), left(coalesce(v_key || ' · ', '') || coalesce(p_body, ''), 240),
          '/bei-mir#f-' || p_q.id);
end;
$$;

revoke execute on function public.question_notify(uuid, text, public.ticket_questions, uuid, text) from public, anon, authenticated;

create or replace function public.question_ask(
  p_ticket uuid, p_to uuid, p_title text, p_short text, p_suggestion text, p_choices jsonb,
  p_more text default '', p_as uuid default null, p_facts jsonb default '[]'::jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_choices jsonb;
  q public.ticket_questions;
begin
  if not public.question_partner(v_who) or not public.question_partner(p_to) or p_to = v_who then
    raise exception 'not allowed';
  end if;
  -- without a ticket is allowed (Caleb 16.12.): it can be linked later with question_link_ticket
  if p_ticket is not null and not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  -- answers to tap: trimmed, without empty ones and doubles, at most 3
  select coalesce(jsonb_agg(c order by n), '[]'::jsonb) into v_choices
    from (select distinct on (lower(trim(x))) trim(x) c, n
            from jsonb_array_elements_text(coalesce(p_choices, '[]'::jsonb)) with ordinality e(x, n)
           where trim(x) <> '' order by lower(trim(x)), n) s;
  if jsonb_array_length(v_choices) > 3 then
    raise exception 'too many choices';
  end if;

  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, title, short_text, more_context, suggestion, choices, facts)
  values (p_ticket, v_who, p_to, auth.uid(), trim(p_title), trim(coalesce(p_short, '')), trim(coalesce(p_more, '')),
          nullif(trim(coalesce(p_suggestion, '')), ''), v_choices, public.question_clean_facts(p_facts))
  returning * into q;

  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'frage', q.title);
  perform public.question_notify(p_to, 'frage_neu', q, v_who, coalesce(q.suggestion, q.short_text));
  return q.id;
end;
$$;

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
  -- without a ticket is allowed (Caleb 16.12.): it can be linked later with question_link_ticket
  if p_ticket is not null and not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception 'missing fields';
  end if;
  insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, title, short_text, more_context, facts)
  values (p_ticket, v_who, p_to, auth.uid(), 'info', trim(p_title), trim(coalesce(p_short, '')), trim(coalesce(p_more, '')), public.question_clean_facts(p_facts))
  returning * into q;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'info', q.title);
  perform public.question_notify(p_to, 'frage_info', q, v_who, q.short_text);
  return q.id;
end;
$$;


-- link a question (or info) to a ticket – or move it to another one; both sides may do it
create or replace function public.question_link_ticket(p_question uuid, p_ticket uuid, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  v_key text;
begin
  select * into q from public.ticket_questions where id = p_question for update;
  if not found or v_who not in (q.asked_by, q.asked_to) then
    raise exception 'not allowed';
  end if;
  select t.key into v_key from public.it_tickets t where t.id = p_ticket and t.deleted_at is null;
  if v_key is null then
    raise exception 'not allowed';
  end if;
  update public.ticket_questions set ticket_id = p_ticket, updated_at = now() where id = q.id;
  update public.ticket_history set ticket_id = p_ticket where question_id = q.id;
  update public.it_purchases set ticket_id = p_ticket, updated_at = now() where question_id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
  values (p_ticket, q.id, v_who, auth.uid(), 'ticket_verknuepft',
          (select t.key from public.it_tickets t where t.id = q.ticket_id), v_key);
  update public.it_tickets set updated_at = now() where id = p_ticket;
end;
$$;
revoke execute on function public.question_link_ticket(uuid, uuid, uuid) from public, anon;
grant execute on function public.question_link_ticket(uuid, uuid, uuid) to authenticated;
