-- 0119 – WICH-26.2: Vorhandene Tickets werden Aufgaben (Niclas E-Mail 14, Antwort auf den Vorschlag vom 23.12.)
-- Diese Migration legt nur die Funktion an. Umgestellt wird erst, wenn jemand sie aufruft – im Testsystem gleich,
-- in der Live-Version am Tag, an dem Schritt 2 live geht:  select public.task_takeover();
--
-- Regeln (E-Mail 14):
-- 1. Aufgaben werden nur die offenen WICH-Tickets, bei denen die Geschäftsführung Prüfer ist.
-- 2. Ein Tag, der noch kommt, gilt als zugesagt („In Arbeit“). Ein vergangener Tag oder kein Tag → „Wartet auf Tag“.
--    IT & KI nennt den Tag am ersten Arbeitstag nach der Umstellung (T1).
-- 3. „Zur Prüfung“ → „Zur Freigabe“, liegt bei der Geschäftsführung.
-- 4. Alles andere bleibt im IT-Board. (Vorher: bei allem, was von der Geschäftsführung kommt oder einen Termin hat,
--    die Geschäftsführung als Prüfer eintragen – vor allem WICH-14.)
-- 5. Offene Fehlermeldungen (BUG), die die Geschäftsführung selbst gemeldet hat, werden Aufgaben „kaputt“ (T2).
-- 6. Erledigte Tickets und Ideen bleiben, wie sie sind. Gelöscht wird nichts; im Verlauf steht der alte Status.
-- Läuft die Funktion zweimal, übernimmt sie nichts doppelt.

create or replace function public.task_takeover()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  t record;
  v_today date := (now() at time zone 'Europe/Berlin')::date;
  v_it uuid;
  v_status text;
  v_due timestamptz;
  v_n jsonb := '{}'::jsonb;
  c_auf int := 0; c_wartet int := 0; c_arbeit int := 0; c_frei int := 0; c_kaputt int := 0;
  v_before int;
  v_q uuid;
begin
  select count(*) into v_before from public.it_tickets where deleted_at is null;
  -- IT & KI: an active admin without the management role
  select r.user_id into v_it
    from public.user_roles r join public.profiles p on p.id = r.user_id
   where r.role = 'admin' and p.is_active and not public.has_role(r.user_id, 'management')
   order by p.id limit 1;

  for t in
    select x.*,
           case when x.series = 'BUG' then x.reporter else x.reviewer end as gf
      from public.it_tickets x
     where x.deleted_at is null and x.status <> 'erledigt'
       and ((x.series = 'WICH' and public.has_role(x.reviewer, 'management'))
            or (x.series = 'BUG' and public.has_role(x.reporter, 'management')))
       and not exists (select 1 from public.ticket_questions q where q.ticket_id = x.id and q.kind = 'aufgabe')
     order by x.created_at
  loop
    if t.series = 'WICH' and t.status = 'pruefung' then
      v_status := 'zur_freigabe';
    elsif t.series = 'WICH' and t.due_date is not null and t.due_date >= v_today and public.is_working_day(t.due_date) then
      v_status := 'in_arbeit';
    else
      v_status := 'wartet_auf_tag';
    end if;
    v_due := case when t.due_date is not null and v_status <> 'wartet_auf_tag'
                  then (t.due_date + time '18:00') at time zone 'Europe/Berlin' end;

    insert into public.ticket_questions (ticket_id, asked_by, asked_to, acted_by, kind, status, title, short_text, more_context,
                                         choices, facts, due_at, first_due, broken, with_since)
    values (t.id, t.gf, coalesce(t.assignee, v_it), auth.uid(), 'aufgabe', v_status, left(t.title, 200), '',
            coalesce(t.description, ''), '[]'::jsonb, '[]'::jsonb, v_due,
            case when v_due is not null then t.due_date end, t.series = 'BUG', now())
    returning id into v_q;
    insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, old_value, new_value)
    values (t.id, v_q, coalesce(t.assignee, v_it), auth.uid(), 'aufgabe', t.status, 'übernommen als Aufgabe (' || v_status || ')');

    c_auf := c_auf + 1;
    if v_status = 'wartet_auf_tag' then c_wartet := c_wartet + 1; end if;
    if v_status = 'in_arbeit' then c_arbeit := c_arbeit + 1; end if;
    if v_status = 'zur_freigabe' then c_frei := c_frei + 1; end if;
    if t.series = 'BUG' then c_kaputt := c_kaputt + 1; end if;
  end loop;

  return jsonb_build_object(
    'tickets_vorher', v_before,
    'tickets_nachher', (select count(*) from public.it_tickets where deleted_at is null),
    'aufgaben_neu', c_auf, 'wartet_auf_tag', c_wartet, 'in_arbeit', c_arbeit, 'zur_freigabe', c_frei, 'davon_kaputt', c_kaputt);
end;
$$;
revoke all on function public.task_takeover() from public, anon, authenticated;
grant execute on function public.task_takeover() to service_role;
