-- =====================================================================
-- intern-wich-immobilien – WICH-26.1: Olivia (KI) writes the question (build package: case 3, rules O1–O5).
-- Olivia turns a short text into a question with "Angaben" (facts such as Kosten, Wo, Kündigung, Wenn nicht).
-- What is not in the text stays open and shows as "Noch offen, klärt IT & KI" (O1). The original text stays
-- behind "Mehr Kontext ansehen" (O4). Money is never decided by the AI: a cost goes through purchase_report
-- (G1–G3) – Olivia only reads amount and "jeden Monat".
--   * ticket_questions.facts: [{"name": "Kosten", "wert": "6 € im Monat"}, {"name": "Wo", "wert": "", "offen": true}]
--   * question_ask / question_inform / purchase_report get the facts (and purchase_report Olivia's title + original text)
--
-- Run:  npx supabase db push --remote   (main folder)
-- Needs 0001–0100.
-- =====================================================================

alter table public.ticket_questions add column if not exists facts jsonb not null default '[]'::jsonb;
alter table public.ticket_questions drop constraint if exists ticket_questions_facts_check;
alter table public.ticket_questions add constraint ticket_questions_facts_check
  check (jsonb_typeof(facts) = 'array' and jsonb_array_length(facts) <= 12);

-- only name/wert/offen, short texts, at most 12; an empty value counts as open
create or replace function public.question_clean_facts(p jsonb)
returns jsonb
language sql immutable
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', left(trim(f->>'name'), 60),
           'wert', left(trim(coalesce(f->>'wert', '')), 300),
           'offen', trim(coalesce(f->>'wert', '')) = '' or coalesce(f->>'offen', '') = 'true')
         order by n), '[]'::jsonb)
    from (select f, n from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality e(f, n)
           where jsonb_typeof(f) = 'object' and trim(coalesce(f->>'name', '')) <> '' limit 12) s;
$$;

drop function if exists public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid);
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
  if not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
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

drop function if exists public.question_inform(uuid, uuid, text, text, text, uuid);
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
  if not exists (select 1 from public.it_tickets t where t.id = p_ticket and t.deleted_at is null) then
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

drop function if exists public.purchase_report(uuid, uuid, text, numeric, boolean, text, uuid);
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
  v_reason text;
  v_qid uuid;
  v_facts jsonb;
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
  v_eur := replace(to_char(v_amount, 'FM999990.00'), '.', ',') || ' €';
  -- the cost always shows as the first fact
  v_facts := jsonb_build_array(jsonb_build_object('name', 'Kosten', 'wert', v_eur || case when p_recurring then ' im Monat' else ' einmalig' end))
             || coalesce((select jsonb_agg(f) from jsonb_array_elements(coalesce(p_facts, '[]'::jsonb)) f where lower(f->>'name') <> 'kosten'), '[]'::jsonb);

  if not p_recurring and v_amount <= s.single_limit and v_total + v_amount <= s.month_limit then
    -- G1: decided alone → info with the month status
    v_qid := public.question_inform(p_ticket, p_to, coalesce(nullif(trim(p_title), ''), 'Kauf: ' || trim(p_what) || ' (' || v_eur || ')'),
      'Selbst entschieden (bis ' || trim(to_char(s.single_limit, 'FM9990')) || ' €). Stand ' || v_month || ': '
        || replace(to_char(v_total + v_amount, 'FM999990.00'), '.', ',') || ' € von ' || trim(to_char(s.month_limit, 'FM99990')) || ' €.'
        || coalesce(' ' || nullif(trim(p_why), ''), ''),
      coalesce(p_more, ''), p_as, v_facts);
    insert into public.it_purchases (ticket_id, question_id, what, amount, recurring, decided, status, created_by)
    values (p_ticket, v_qid, trim(p_what), v_amount, false, 'selbst', 'genehmigt', v_who);
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
    values (p_ticket, v_qid, v_who, auth.uid(), 'kauf_gemeldet', trim(p_what) || ' ' || v_eur || ' (selbst)');
    return 'info';
  end if;

  -- G2/G3: a question
  v_reason := case
    when p_recurring then 'Kostet regelmäßig – das ist immer eine Frage.'
    when v_amount > s.single_limit then 'Über ' || trim(to_char(s.single_limit, 'FM9990')) || ' € – das ist eine Frage.'
    else 'Mit diesem Kauf wären es ' || replace(to_char(v_total + v_amount, 'FM999990.00'), '.', ',') || ' € im ' || v_month
         || ' – mehr als ' || trim(to_char(s.month_limit, 'FM99990')) || ' €.'
  end;
  v_qid := public.question_ask(p_ticket, p_to,
    coalesce(nullif(trim(p_title), ''), 'Kauf: ' || trim(p_what) || ' (' || v_eur || (case when p_recurring then ' regelmäßig' else '' end) || ')?'),
    coalesce(nullif(trim(p_why), '') || ' ', '') || v_reason, 'Kaufen', '[]'::jsonb, coalesce(p_more, ''), p_as, v_facts);
  insert into public.it_purchases (ticket_id, question_id, what, amount, recurring, decided, status, created_by)
  values (p_ticket, v_qid, trim(p_what), v_amount, coalesce(p_recurring, false), 'gefragt', 'offen', v_who);
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value)
  values (p_ticket, v_qid, v_who, auth.uid(), 'kauf_gemeldet', trim(p_what) || ' ' || v_eur || ' (Frage)');
  return 'frage';
end;
$$;

revoke execute on function public.question_clean_facts(jsonb) from public, anon;
revoke execute on function public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid, jsonb) from public, anon;
revoke execute on function public.question_inform(uuid, uuid, text, text, text, uuid, jsonb) from public, anon;
revoke execute on function public.purchase_report(uuid, uuid, text, numeric, boolean, text, uuid, text, text, jsonb) from public, anon;
grant execute on function public.question_clean_facts(jsonb),
  public.question_ask(uuid, uuid, text, text, text, jsonb, text, uuid, jsonb),
  public.question_inform(uuid, uuid, text, text, text, uuid, jsonb),
  public.purchase_report(uuid, uuid, text, numeric, boolean, text, uuid, text, text, jsonb)
  to authenticated;
