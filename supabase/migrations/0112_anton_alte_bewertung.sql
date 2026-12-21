-- 0112 – WICH-7.9: Antons Wochenlauf hängt nicht mehr an einer alten Bewertung (Caleb 21.12.2026)
-- Vorher: Lag eine Bewertung noch offen (KI arbeitet, Prüfung oder Freigabe), gab der Montagslauf nur diese zurück
-- („war schon offen“). AUF-7 aus KW 49 blockierte so jeden Montag.
-- Jetzt: Ist die offene Bewertung älter als 6 Tage, wird sie als „veraltet“ abgeschlossen und die neue Woche startet.
-- Eine Bewertung aus dieser Woche bleibt wie bisher die einzige offene. Klappt das Abschließen nicht (zum Beispiel
-- wegen einer Prüfliste), bleibt alles wie bisher.
create or replace function public.anton_anzeigen_start(p_umfang text default 'laufend')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();      -- null when the server service starts the Monday run
  v_approver uuid;
  v public.it_tickets;
  v_umfang text := case when p_umfang in ('laufend', 'aktiv', 'alle_90') then p_umfang else 'laufend' end;
begin
  if v_me is not null then
    perform public.require_admin_aal2();
    v_approver := v_me;
    update public.ki_assistant_settings set standard_freigabe = v_me where agent = 'anton';
  else
    select standard_freigabe into v_approver from public.ki_assistant_settings where agent = 'anton';
    if v_approver is null then
      raise exception 'Noch niemand hat Anton per Knopf gestartet – keine Freigabe bekannt.';
    end if;
  end if;
  -- one open review at a time
  select * into v from public.it_tickets
   where team_task = 9 and route_writer = 'anton' and deleted_at is null
     and route_step in ('ki', 'pruefung', 'freigabe')
   order by created_at desc limit 1;
  if v.id is not null then
    if v.created_at > now() - interval '6 days' then
      return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', true);
    end if;
    -- older than 6 days: close it as outdated, then start the new week
    begin
      update public.it_tickets
         set route_step = 'erledigt', status = 'erledigt', done_at = coalesce(done_at, now())
       where id = v.id;
      insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
      values (v.id, v_me, 'route_step', v.route_step, 'erledigt'),
             (v.id, v_me, 'route_message', null, 'Veraltet: neue Woche, Antons neue Bewertung startet.');
    exception when others then
      return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', true);
    end;
  end if;

  insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by,
                                 team_task, route_step, route_writer, route_checker, route_approver, route_details, status)
  values ('AUF', 'Anton: Anzeigen bewerten (KW ' || to_char(now() at time zone 'Europe/Berlin', 'IW/IYYY') || ')',
          '', 'normal', v_approver, v_approver, v_me,
          9, 'ki', 'anton', null, v_approver,
          jsonb_build_object('auftrag', 'Bewerte die Anzeigen aus den Daten (Zahlen, Bild, Text) und schlage je Anzeige genau eine Änderung vor.',
                             'gestartet', case when v_me is null then 'automatisch (Montag)' else 'per Knopf' end,
                             'umfang', v_umfang),
          'in_arbeit')
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
  values (v.id, v_me, 'created', v_approver::text), (v.id, v_me, 'route_step', 'ki');
  perform public.it_participants_add(v.id, array[v_approver], v_approver);
  return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', false);
end;
$$;
revoke all on function public.anton_anzeigen_start(text) from public, anon;
grant execute on function public.anton_anzeigen_start(text) to authenticated, service_role;
