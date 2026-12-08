-- =====================================================================
-- intern-wich-immobilien – Anton's campaign decision as a card, WICH-7.8 (Caleb 08.12.2026)
--
--  "Make it more interesting to read": the ticket description is now short lines instead of one block, and the
--  figures are also stored as structured values (route_details.werte) for the decision card in the app
--  (source vs. best source, target). Anton's answer comes as fields (recommendation, reasons, uncertainty,
--  what is missing, next step) and is stored as one result row (ki_ergebnis_punkte, ref "E1").
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0074.
-- =====================================================================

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
  v_text   text;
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

  -- the text Anton reads (unchanged content, one fact per line)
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
  -- the ticket description people read: short and in lines
  v_text := format(
    E'Anton bereitet die Entscheidung über die Kampagne „%s“ vor: weiterlaufen, ändern, Budget umschichten oder pausieren. Entscheiden wird Niclas.\n\n'
    '• „%s“: %s Leads → %s Termine → %s Aufträge (%s %%) → %s verkauft\n'
    '• Vergleich „%s“: %s Leads → %s Termine → %s Aufträge (%s %%) → %s verkauft\n'
    '• Ziel „Aus Lead wird Auftrag“: mindestens %s %%\n\n'
    'Zahlen: Akquise-Export, dieses Jahr. Werbekosten je Quelle gibt es erst mit WICH-18.',
    z ->> 'quelle', z ->> 'quelle', q ->> 'leads', q ->> 'termin', q ->> 'auftrag', replace(z ->> 'rate', '.', ','), q ->> 'verkauft',
    z ->> 'b_quelle', b ->> 'leads', b ->> 'termin', b ->> 'auftrag', replace(z ->> 'b_rate', '.', ','), b ->> 'verkauft',
    replace(z ->> 'ziel', '.', ','));

  insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by,
                                 team_task, route_step, route_writer, route_checker, route_approver, route_details, status)
  values ('AUF', left('Anton: Entscheidung vorbereiten – Kampagne „' || (z ->> 'quelle') || '“', 200),
          v_text, 'normal', v_me, v_me, v_me,
          14, 'ki', 'anton', null, v_me,
          jsonb_build_object(
            'auftrag', 'Bereite die Entscheidung vor: Soll die Kampagne „' || (z ->> 'quelle') || '“ so weiterlaufen, geändert werden '
                       'oder soll Budget in eine andere Kampagne fließen? Gib eine klare Empfehlung (Weiterlaufen / Ändern / Umschichten) '
                       'mit Begründung aus den Zahlen unten, nenne die wichtigste Unsicherheit und was zur Entscheidung noch fehlt. '
                       'Entscheiden wird Niclas.',
            'zahlen', fmt,
            'vorschlag', p_vorschlag,
            'gestartet', 'aus „Vorschläge aus den Zahlen“',
            -- structured values for the decision card in the app (not shown to Anton as text)
            'werte', jsonb_build_object(
              'quelle', jsonb_build_object('name', z ->> 'quelle', 'leads', (q ->> 'leads')::int, 'termin', (q ->> 'termin')::int,
                          'angenommen', (q ->> 'angenommen')::int, 'auftrag', (q ->> 'auftrag')::int, 'verkauft', (q ->> 'verkauft')::int,
                          'provision', round(coalesce((q ->> 'provision')::numeric, 0)), 'rate', (z ->> 'rate')::numeric),
              'vergleich', jsonb_build_object('name', z ->> 'b_quelle', 'leads', (b ->> 'leads')::int, 'termin', (b ->> 'termin')::int,
                          'angenommen', (b ->> 'angenommen')::int, 'auftrag', (b ->> 'auftrag')::int, 'verkauft', (b ->> 'verkauft')::int,
                          'provision', round(coalesce((b ->> 'provision')::numeric, 0)), 'rate', (z ->> 'b_rate')::numeric),
              'ziel', (z ->> 'ziel')::numeric)),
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
