-- =====================================================================
-- intern-wich-immobilien – WICH-3.2 Alle sehen alle Tickets + unsere offenen Arbeiten als Tickets
--
--  * Entscheidung Caleb (20.11.2026): Alle Mitarbeitenden sehen alle Tickets und Aufgaben (WICH, IT, AUF),
--    inkl. Kommentare, Dateien und Verlauf, und können kommentieren. Auf dem eigenen Dashboard erscheint
--    weiterhin nur, was einen selbst betrifft; alles andere unter „Alle Tickets“ (mit Filtern).
--    Ändern (Status usw.) bleibt wie bisher: Verantwortliche:r, Ersteller:in (AUF), Prüfer:in, Admins (WICH/IT).
--  * Vorbelegt: die restliche Arbeit an WICH-3 als Unteraufgaben, ein neues Ticket „Livegang“ (offene Punkte
--    aus WICH-1.4) mit Unteraufgaben. Verantwortlich: Caleb, Prüfer: Niclas (je Haupt-Ticket).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0019.
-- =====================================================================

-- 1. Sichtbarkeit: alle aktiven, angemeldeten Personen sehen alle Tickets
create or replace function public.ticket_visible_direct(p_ticket uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.it_tickets t where t.id = p_ticket)
     and exists (select 1 from public.profiles pr where pr.id = p_user and pr.is_active);
$$;

-- 2. Unsere offenen Arbeiten als Tickets (nur einmal anlegen)
do $$
declare
  v_caleb  uuid := (select id from public.profiles where email = 'james@wich-immobilien.de');
  v_niclas uuid := (select id from public.profiles where email = 'wich@wich-immobilien.de');
  v_w3     uuid := (select id from public.it_tickets where key = 'WICH-3');
  v_live   uuid;
  r        record;
begin
  if v_caleb is null or v_w3 is null then
    raise notice 'Tickets nicht vorbelegt (Caleb oder WICH-3 nicht gefunden).';
    return;
  end if;
  if v_niclas = v_caleb then v_niclas := null; end if;

  -- Niclas prüft WICH-3 (Abnahme)
  update public.it_tickets set reviewer = coalesce(reviewer, v_niclas) where id = v_w3;

  -- a) Unteraufgaben von WICH-3
  for r in select * from (values
    (1, 'WICH-3.1 Grundgerüst', 'erledigt', 'normal',
     'Layout mit Seitenmenü, Hell-/Dunkelmodus, Menü je Rolle, onOffice-Benutzer + Testkonto je Person, „Ansicht als …“, Testkonten-Skript. Migration 0015.'),
    (2, 'WICH-3.3 IT-Tickets und Board', 'erledigt', 'normal',
     'Problem melden, IT-Board, WICH-x / IT-x, Verlauf, Kommentare, Dateien, Benachrichtigungen. Migration 0016.'),
    (3, 'WICH-3.2 Aufgaben, Beteiligte, Unteraufgaben, Prüfung', 'in_arbeit', 'normal',
     E'AUF-x, Beteiligte, Unteraufgaben, Prüfer:in + „Zur Prüfung“, schwaches Internet, alle sehen alle Tickets.\n\nNoch offen:\n- Seite „Alle Tickets“ mit Filtern testen\n- Supabase-Warnung im Terminal behoben? (getAuthenticatorAssuranceLevel ersetzt)'),
    (4, 'WICH-3.4 onOffice lesend', 'neu', 'hoch',
     E'Lesender Zugriff über die onOffice-API (Schlüssel + Secret nur in web/.env).\n\n- Termine inkl. Notartermine\n- Objekte mit Status\n- Abruf ca. alle 15 Minuten\n- Je Person über den onOffice-Benutzer im Profil\n- Handy-tauglich'),
    (5, 'WICH-3.5 „Mein Tag“-Dashboards je Rolle', 'neu', 'normal',
     E'Vorlagen nach Niclas'' Entwürfen (Wich OS):\n\n- Marketing\n- Backoffice\n- Vertrieb\n- IT (Board)\n\nInhalt: heute fällig, überfällig, offen, Tickets, onOffice-Termine und -Objekte.'),
    (6, 'WICH-3.6 Doku und Abnahme', 'neu', 'normal',
     E'- Wiki-Seiten zu 3.1–3.5 aktualisieren (npm run doku:sync)\n- Demo mit Niclas\n- Freigabe, Merge in main mit git merge --no-ff')
  ) x(n, title, status, priority, descr) loop
    if not exists (select 1 from public.it_tickets where parent_id = v_w3 and title = r.title) then
      insert into public.it_tickets (series, parent_id, title, description, priority, status, reporter, assignee, created_by, done_at)
      values ('WICH', v_w3, r.title, r.descr, r.priority, r.status, v_caleb, v_caleb, v_caleb,
              case when r.status = 'erledigt' then now() end);
    end if;
  end loop;

  -- b) Livegang (offene Punkte WICH-1.4) mit Unteraufgaben
  select id into v_live from public.it_tickets where series = 'WICH' and parent_id is null and title = 'Livegang Wich Immobilien Intern (WICH-1.4)';
  if v_live is null then
    insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, reviewer, created_by)
    values ('WICH', 'Livegang Wich Immobilien Intern (WICH-1.4)',
            'Anleitung, Abnahme und Livegang. Die Unteraufgaben sind die offenen Punkte, über die Niclas entscheidet bzw. die vor dem Livegang erledigt sein müssen.',
            'normal', 'neu', v_caleb, v_caleb, v_niclas, v_caleb)
    returning id into v_live;
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v_live, v_caleb, 'created', 'neu');
  end if;

  for r in select * from (values
    ('Kosten: OpenRouter-Monatslimit (Chat + Sprache)', 'Entscheidung Niclas: Monatslimit für KI-Chat und Sprache festlegen.'),
    ('Supabase Pro für wich-prod', 'Entscheidung Niclas: ca. 25 $/Monat, tägliche Backups. Danach Projekt wich-prod anlegen.'),
    ('Hosting und Adresse', 'Entscheidung Niclas: Hosting (z. B. Cloudflare) und Adresse (z. B. intern.wich-immobilien.de). Prüfen: läuft die KI-Antwort weiter, wenn die Verbindung abbricht?'),
    ('🔒 Bereiche festlegen', 'Welche vertraulichen Bereiche, wer ist eingetragen; Grenze Datenbank-Zugriff (Option A Owner Niclas / B Verschlüsselung).'),
    ('Datenschutz', E'- Brevo-AVV\n- OpenRouter-DPA\n- Mitarbeitende informieren (Anmeldezeit + Änderungen mit Namen)\n- ggf. Betriebsrat\n- Alle sehen Kundendaten (wie in onOffice)\n- Alle sehen alle Tickets und Aufgaben'),
    ('Brevo-API-Schlüssel', 'Für E-Mail-Benachrichtigungen; IP-Freigabe nach dem Hosting.'),
    ('Voxtral-Stimme EU prüfen', 'TTS-Verfügbarkeit in der EU prüfen, deutsche/englische Stimme setzen.'),
    ('npm audit vor Livegang', 'npm audit --omit=dev prüfen (nie --force).'),
    ('Name „Wich Immobilien Intern“ überall', 'Header, E-Mails, Authenticator-Name. Doku ist bereits umgestellt.'),
    ('Logo-Blau klären', 'Logo #008bcc oder Markenblau #028ccc? Die App nutzt vorerst #028ccc.'),
    ('„Ansicht als …“ auf Nur Vorschau', 'Vor dem Livegang im Admin-Bereich umstellen.'),
    ('Excalidraw-Schriften aus Git entfernen', 'git rm -r --cached public/excalidraw (im Ordner web), falls noch nicht erledigt.')
  ) x(title, descr) loop
    if not exists (select 1 from public.it_tickets where parent_id = v_live and title = r.title) then
      insert into public.it_tickets (series, parent_id, title, description, priority, status, reporter, assignee, created_by)
      values ('WICH', v_live, r.title, r.descr, 'normal', 'neu', v_caleb, v_caleb, v_caleb);
    end if;
  end loop;

  -- „angelegt“ im Verlauf der neuen Unteraufgaben
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
  select t.id, v_caleb, 'created', p.key
    from public.it_tickets t join public.it_tickets p on p.id = t.parent_id
   where p.id in (v_w3, v_live)
     and not exists (select 1 from public.it_ticket_events e where e.ticket_id = t.id);
end;
$$;
