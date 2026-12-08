-- =====================================================================
-- intern-wich-immobilien – Anton prepares a campaign decision (task 14), WICH-7.8 (Caleb 08.12.2026)
--
--  The suggestion "Kampagne „…“: viele Leads, wenige Aufträge" (0073, rule quelle_schwach) no longer creates a plain
--  task: it starts a KI-team ticket for Anton, task 14 "Kampagnen-Entscheidung vorbereiten" (Niclas's catalogue).
--  Anton writes a recommendation (keep running / change / move budget) from the figures stored in the ticket and his
--  knowledge page "Kampagnen steuern und Budget"; the admin who clicked approves – the decision stays with Niclas.
--  The figures are taken from the database at the moment of the click (route_details), so Anton never calculates and
--  never sees customer data: source names and sums only.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0073.
-- =====================================================================

-- whole number in German style: 107293 → 107.293 (empty → –)
create or replace function public.de_zahl(n numeric)
returns text
language sql immutable set search_path = ''
as $$ select coalesce(translate(to_char(round(n), 'FM999,999,999,990'), ',', '.'), '–') $$;

create or replace function public.anton_entscheidung_start(p_vorschlag text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  v_jahr   date := date_trunc('year', current_date)::date;
  v_vor    jsonb;
  z        jsonb;
  q        jsonb;
  b        jsonb;
  v_alle   jsonb;
  v_meta   jsonb;
  v        public.it_tickets;
  fmt      text;
begin
  -- numbers in German style for the text Anton reads (1.234 and 4,2)
  perform public.require_admin_aal2();
  select x into v_vor from jsonb_array_elements(public.kennzahlen_vorschlaege() -> 'vorschlaege') x
   where x ->> 'id' = p_vorschlag and x ->> 'regel' = 'quelle_schwach';
  if v_vor is null then
    raise exception 'Vorschlag nicht (mehr) vorhanden';
  end if;
  z := v_vor -> 'z';

  -- one open decision per source: return the open one instead of starting a second
  select * into v from public.it_tickets
   where team_task = 14 and route_writer = 'anton' and deleted_at is null
     and route_step in ('ki', 'pruefung', 'freigabe') and route_details ->> 'vorschlag' = p_vorschlag
   order by created_at desc limit 1;
  if v.id is not null then
    return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', true);
  end if;

  v_alle := public.kennzahlen_trichter(v_jahr, current_date, false);
  v_meta := public.kennzahlen_trichter(v_jahr, current_date, true);
  select x into q from jsonb_array_elements(v_alle -> 'quellen') x where x ->> 'quelle' = z ->> 'quelle';
  select x into b from jsonb_array_elements(v_alle -> 'quellen') x where x ->> 'quelle' = z ->> 'b_quelle';

  fmt := format(
    E'Quelle „%s“ (dieses Jahr, Stand Akquise-Export): %s Leads, %s Termine vereinbart, %s Termine angenommen, %s Aufträge, %s verkauft, %s € Provision (netto). Aus Lead wird Auftrag: %s %%.\n'
    'Vergleich – beste Meta-Quelle „%s“: %s Leads, %s Termine vereinbart, %s Termine angenommen, %s Aufträge, %s verkauft, %s € Provision. Aus Lead wird Auftrag: %s %%.\n'
    'Ziel „Aus Lead wird Auftrag“: mindestens %s %%.\n'
    'Alle Meta-Leads dieses Jahr: %s Leads, %s Termine, %s Aufträge, %s verkauft, Meta-Ausgaben gesamt %s €.\n'
    'Werbekosten je einzelner Quelle liegen NICHT vor (die Verknüpfung Lead ↔ Kampagne kommt erst mit WICH-18) – rechne keine aus.',
    z ->> 'quelle', q ->> 'leads', q ->> 'termin', q ->> 'angenommen', q ->> 'auftrag', q ->> 'verkauft', public.de_zahl((q ->> 'provision')::numeric), replace(z ->> 'rate', '.', ','),
    z ->> 'b_quelle', b ->> 'leads', b ->> 'termin', b ->> 'angenommen', b ->> 'auftrag', b ->> 'verkauft', public.de_zahl((b ->> 'provision')::numeric), replace(z ->> 'b_rate', '.', ','),
    replace(z ->> 'ziel', '.', ','),
    (v_meta -> 'schritte') ->> 'leads', (v_meta -> 'schritte') ->> 'termin', (v_meta -> 'schritte') ->> 'auftrag',
    (v_meta -> 'schritte') ->> 'verkauft', public.de_zahl(coalesce((v_meta ->> 'ausgaben')::numeric, 0)));

  insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by,
                                 team_task, route_step, route_writer, route_checker, route_approver, route_details, status)
  values ('AUF', left('Anton: Entscheidung vorbereiten – Kampagne „' || (z ->> 'quelle') || '“', 200),
          fmt, 'normal', v_me, v_me, v_me,
          14, 'ki', 'anton', null, v_me,
          jsonb_build_object(
            'auftrag', 'Bereite die Entscheidung vor: Soll die Kampagne „' || (z ->> 'quelle') || '“ so weiterlaufen, geändert werden '
                       'oder soll Budget in eine andere Kampagne fließen? Gib eine klare Empfehlung (Weiterlaufen / Ändern / Umschichten) '
                       'mit Begründung aus den Zahlen unten, nenne die wichtigste Unsicherheit und was zur Entscheidung noch fehlt. '
                       'Entscheiden wird Niclas.',
            'zahlen', fmt,
            'vorschlag', p_vorschlag,
            'gestartet', 'aus „Vorschläge aus den Zahlen“'),
          'in_arbeit')
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
  values (v.id, v_me, 'created', v_me::text), (v.id, v_me, 'route_step', 'ki');
  perform public.it_participants_add(v.id, array[v_me], v_me);
  return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', false);
end;
$$;
revoke all on function public.anton_entscheidung_start(text) from public, anon;
grant execute on function public.anton_entscheidung_start(text) to authenticated, service_role;
