-- 0103: euro amounts in German style everywhere (Caleb 16.12.: "578899,00 €" → "578.899 €").
-- eur_text: thousands with a dot, decimals with a comma and only when not zero: 6 → "6 €", 12.5 → "12,50 €",
-- 1234567 → "1.234.567 €". The old format also broke from 1 million on ("######").
-- purchase_report is the same as in 0101, only the amounts go through eur_text.

create or replace function public.eur_text(p numeric)
returns text
language sql immutable set search_path = ''
as $$
  select case when p is null then '' else
    case when p < 0 then '-' else '' end
    || replace(trim(to_char(trunc(abs(round(p, 2))), 'FM999,999,999,990')), ',', '.')
    || case when round(abs(p), 2) <> trunc(abs(round(p, 2)))
            then ',' || lpad(((round(abs(p), 2) - trunc(abs(round(p, 2)))) * 100)::int::text, 2, '0')
            else '' end
    || ' €'
  end
$$;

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
  v_eur := public.eur_text(v_amount);
  -- the cost always shows as the first fact
  v_facts := jsonb_build_array(jsonb_build_object('name', 'Kosten', 'wert', v_eur || case when p_recurring then ' im Monat' else ' einmalig' end))
             || coalesce((select jsonb_agg(f) from jsonb_array_elements(coalesce(p_facts, '[]'::jsonb)) f where lower(f->>'name') <> 'kosten'), '[]'::jsonb);

  if not p_recurring and v_amount <= s.single_limit and v_total + v_amount <= s.month_limit then
    -- G1: decided alone → info with the month status
    v_qid := public.question_inform(p_ticket, p_to, coalesce(nullif(trim(p_title), ''), 'Kauf: ' || trim(p_what) || ' (' || v_eur || ')'),
      'Selbst entschieden (bis ' || public.eur_text(s.single_limit) || '). Stand ' || v_month || ': '
        || public.eur_text(v_total + v_amount) || ' von ' || public.eur_text(s.month_limit) || '.'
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
    when v_amount > s.single_limit then 'Über ' || public.eur_text(s.single_limit) || ' – das ist eine Frage.'
    else 'Mit diesem Kauf wären es ' || public.eur_text(v_total + v_amount) || ' im ' || v_month
         || ' – mehr als ' || public.eur_text(s.month_limit) || '.'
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

grant execute on function public.eur_text(numeric) to authenticated;
revoke execute on function public.purchase_report(uuid, uuid, text, numeric, boolean, text, uuid, text, text, jsonb) from public, anon;
grant execute on function public.purchase_report(uuid, uuid, text, numeric, boolean, text, uuid, text, text, jsonb) to authenticated;
