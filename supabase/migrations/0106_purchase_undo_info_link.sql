-- 0106 (WICH-26.1, small fix 16.12.): the info after a cancellation / return ("… gekündigt zum 31. Dezember")
-- is linked to its purchase question (source_question) and carries the cost, so "Bei mir" shows it as € like the purchase.
-- Same as 0100, plus the link and the cost fact.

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
  -- the info belongs to the purchase question → "Bei mir" shows it as € (Caleb 16.12.)
  update public.ticket_questions set source_question = q.id where id = v_info;
end;
$$;
