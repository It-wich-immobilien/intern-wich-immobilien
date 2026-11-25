-- =====================================================================
-- intern-wich-immobilien – Unteraufgaben für alle WICH-Tickets + neues Ticket „KI-Ticket-Assistent“
--
--  * Entscheidung Caleb (20.11.2026): Jedes WICH-Ticket bekommt seine Unteraufgaben wie WICH-3,
--    vollständig beschrieben:
--      - WICH-1 Dokumentationsplattform: 1.1 Login und Rollen, 1.2 Wiki, 1.3 KI-Chat (erledigt),
--        1.4 Anleitung, Abnahme und Livegang (offen – mit allen offenen Punkten)
--      - WICH-2 Rollenorganigramm: 2.1 Unterlagen (wartet), 2.2 Wiki-Struktur, 2.3 Rollen-Seiten, 2.4 Doku
--      - WICH-4 onOffice-Anbindung: 4.1 E-Mails, 4.2 Verlauf je Objekt (erledigt in WICH-3.4), 4.3 Antworten, 4.4 Doku
--    WICH-3: Stand der Unteraufgaben aktualisiert (3.2 + 3.4 erledigt, 3.5 + 3.6 in Arbeit).
--  * Neues Entwicklungs-Ticket „KI-Ticket-Assistent“ (besprochen mit Caleb, Idee mit Niclas):
--    KI beantwortet aus Wiki + gelösten Tickets, legt Tickets im Gespräch an, hilft auf dem IT-Board,
--    lernt aus jeder Lösung (Seite „Bekannte Probleme und Lösungen“).
--  * WICH-1 geht auf „In Arbeit“, weil 1.4 (Livegang) noch offen ist – ein Haupt-Ticket ist erst
--    erledigt, wenn alle Unteraufgaben erledigt sind.
--  * Verantwortlich: Caleb, Prüfer: Niclas (Haupt-Tickets). Läuft nur einmal (prüft Titel).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0028.
-- =====================================================================

do $$
declare
  v_caleb  uuid := (select id from public.profiles where email = 'james@wich-immobilien.de');
  v_niclas uuid := (select id from public.profiles where email = 'wich@wich-immobilien.de');
  v_parent uuid;
  v_ki     uuid;
  r        record;
begin
  if v_caleb is null then
    raise notice 'Unteraufgaben nicht angelegt (Caleb nicht gefunden).';
    return;
  end if;
  if v_niclas = v_caleb then v_niclas := null; end if;

  -- ---------------------------------------------------------------
  -- 1. Unteraufgaben (je Haupt-Ticket; Nummer vergibt die Datenbank: WICH-1.1, WICH-1.2 …)
  -- ---------------------------------------------------------------
  for r in select * from (values
    -- WICH-1 Dokumentationsplattform
    ('WICH-1', 1, 'Login und Rollen', 'erledigt', 'normal',
     E'Registrierung nur über die Freigabeliste, E-Mail-Bestätigung (Brevo), Anmeldung, Passwort vergessen, Authenticator-App (TOTP) als Pflicht, Türsteher für alle Seiten, Rollen, Protokoll der An- und Abmeldungen, Deutsch und Englisch.\n\nErledigt am 17.11.2026.'),
    ('WICH-1', 2, 'Wiki und Dokumentationsseiten', 'erledigt', 'normal',
     E'Wiki unter /wiki mit Seitenbaum nach Organigramm, Block-Editor (BlockNote, Mermaid), Bearbeiten / Vorschlagen / Freigeben, Versionen mit Vergleich, Zugriff je Rolle und Person, vertrauliche Bereiche, Bilder, PDFs und Zeichnungen (Excalidraw), Suche, Benachrichtigungen, Doku-Abgleich (npm run doku:sync), Admin-Dashboard.\n\nErledigt am 18.11.2026.'),
    ('WICH-1', 3, 'KI-Chat', 'erledigt', 'normal',
     E'KI-Chat „Frag das Wiki“: antwortet nur aus Wiki-Seiten, die die Person sehen darf (nie aus vertraulichen Bereichen), Quellen als Links, gespeicherte Chats, schwebendes Fenster, Sprache (Diktieren und Gespräch, Voxtral EU). OpenRouter EU, Claude Haiku 5.5, 50 Fragen pro Person und Tag.\n\nErledigt am 19.11.2026.'),
    ('WICH-1', 4, 'Anleitung, Abnahme und Livegang', 'neu', 'hoch',
     E'Bewusst nach WICH-3. Offene Punkte (Entscheidung Niclas):\n\n- Kosten und Limit\n- Supabase Pro für wich-prod\n- Hosting und Adresse (KI-Antwort und onOffice-Abgleich laufen im Hintergrund weiter; Cron für den Abgleich)\n- Vertrauliche Bereiche festlegen\n- Datenschutz: AVV/DPA, Mitarbeitende informieren (inkl. „Ansicht als“, Kundendaten auf der Objektseite, Einsicht-Protokoll)\n- Brevo-Schlüssel\n- Voxtral EU\n- npm audit\n- Name „Wich Immobilien Intern“ überall\n- „Ansicht als“ auf „Nur Vorschau“ stellen\n- Excalidraw-Schriften aus Git\n- Konten in wich-prod neu anlegen (npm run team:anlegen)\n- Anleitung für Mitarbeitende'),
    -- WICH-2 Rollenorganigramm
    ('WICH-2', 1, 'Unterlagen von Niclas', 'wartet', 'normal',
     E'Organigramm mit 162 Rollen (Geschäftsführung + 9 Abteilungen) und die Rollenbeschreibungen. Wartet auf Niclas.'),
    ('WICH-2', 2, 'Wiki-Struktur nach dem Organigramm', 'neu', 'normal',
     E'Seitenbaum im Wiki an das neue Organigramm anpassen (Bereiche, Abteilungen, Zugriff je Rolle). Alte Adressen leiten weiter.'),
    ('WICH-2', 3, 'Rollen-Seiten aus der Vorlage', 'neu', 'normal',
     E'Jede Rolle als eigene Wiki-Seite aus der Rollen-Vorlage (Aufgaben, Verantwortung, Ansprechpartner, Abläufe). Zuerst Marketing & Marke, dann die übrigen Abteilungen.'),
    ('WICH-2', 4, 'Doku und Abnahme', 'neu', 'normal',
     E'- Doku aktualisieren (npm run doku:sync)\n- Demo mit Niclas\n- Freigabe, Merge in main'),
    -- WICH-4 onOffice-Anbindung
    ('WICH-4', 1, 'E-Mails aus onOffice', 'neu', 'normal',
     E'E-Mails zu Objekten und Kontakten aus onOffice in Wich Immobilien Intern anzeigen. Nur lesen.'),
    ('WICH-4', 2, 'Kompletter Verlauf je Objekt', 'erledigt', 'normal',
     E'Mit WICH-3.4 umgesetzt: Objektseite mit Maklerbuch (alle Einträge, Details, vollständiger E-Mail-Text, Anhänge), Interessenten, Termine, Aufgaben, Statistik und Dateien – live aus onOffice, nur lesen, Einsicht wird protokolliert.'),
    ('WICH-4', 3, 'Antworten aus Wich Immobilien Intern', 'neu', 'normal',
     E'Auf E-Mails und Anfragen direkt aus Wich Immobilien Intern antworten; Eintrag landet im onOffice-Maklerbuch.\n\nAchtung: schreibt nach onOffice – vorher Freigabe durch Niclas (bisher gilt: onOffice nur lesen).'),
    ('WICH-4', 4, 'Doku und Abnahme', 'neu', 'normal',
     E'- Doku aktualisieren (npm run doku:sync)\n- Demo mit Niclas\n- Freigabe, Merge in main')
  ) x(parent_key, n, title, status, priority, descr) loop
    v_parent := (select id from public.it_tickets where key = r.parent_key and parent_id is null);
    if v_parent is null then
      raise notice 'Haupt-Ticket % nicht gefunden – übersprungen.', r.parent_key;
      continue;
    end if;
    if not exists (select 1 from public.it_tickets where parent_id = v_parent and title = r.title) then
      insert into public.it_tickets (series, parent_id, title, description, priority, status, reporter, assignee, created_by, done_at)
      values ('WICH', v_parent, r.title, r.descr, r.priority, r.status, v_caleb, v_caleb, v_caleb,
              case when r.status = 'erledigt' then now() end);
    end if;
  end loop;

  -- Prüfer: Niclas auf den Haupt-Tickets
  update public.it_tickets set reviewer = coalesce(reviewer, v_niclas)
   where key in ('WICH-1', 'WICH-2', 'WICH-4') and parent_id is null;

  -- WICH-1 ist erst fertig, wenn 1.4 (Livegang) erledigt ist
  update public.it_tickets set status = 'in_arbeit', done_at = null, updated_at = now()
   where key = 'WICH-1' and parent_id is null and status = 'erledigt'
     and exists (select 1 from public.it_tickets s where s.parent_id = it_tickets.id and s.status <> 'erledigt');
  if found then
    insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
    select id, v_caleb, 'status', 'erledigt', 'in_arbeit' from public.it_tickets where key = 'WICH-1' and parent_id is null;
  end if;

  -- ---------------------------------------------------------------
  -- 2. WICH-3: Stand der Unteraufgaben
  -- ---------------------------------------------------------------
  v_parent := (select id from public.it_tickets where key = 'WICH-3' and parent_id is null);
  if v_parent is not null then
    for r in select * from (values
      ('Aufgaben, Beteiligte, Unteraufgaben, Prüfung', 'erledigt',
       E'AUF-x, Beteiligte, Unteraufgaben mit Punkt-Nummer, Prüfer:in + „Zur Prüfung“, schwaches Internet, alle sehen alle Tickets, vertrauliche Tickets, Verlauf alt → neu. Dateien per Klick, Strg + V und Ziehen in allen Ticket-Formularen und Kommentaren. Migrationen 0017–0024.'),
      ('onOffice lesend', 'erledigt',
       E'Kopie alle 15 Minuten (Benutzer, Objekte, Termine), Kalender (Woche, Team-Tag, Liste, Farben wie onOffice), Objektliste mit Titelbildern, Objektseite wie onOffice (alle Reiter und Boxen, Beteiligte, Interessenten, Suchkunden, Maklerbuch mit E-Mail-Text, Aufgaben, Statistik, Termine, Dateien intern/extern), Protokoll der Kundendaten-Einsicht. Migrationen 0025–0028.'),
      ('„Mein Tag“-Dashboards je Rolle', 'in_arbeit',
       E'Gebaut: Mein Dashboard (Heute, Notartermine, Woche, meine Objekte), Vertrieb, Backoffice, Marketing.\n\nOffen: Antworten von Sandra (Backoffice) und Marketing einarbeiten – Fragenliste als Doc.'),
      ('Doku und Abnahme', 'in_arbeit',
       E'- Wiki-Seiten zu 3.1–3.5 aktualisieren (npm run doku:sync)\n- Demo mit Niclas\n- Freigabe, Merge in main mit git merge --no-ff')
    ) x(title, status, descr) loop
      insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
      select t.id, v_caleb, 'status', t.status, r.status
        from public.it_tickets t
       where t.parent_id = v_parent and t.title = r.title and t.status <> r.status;
      update public.it_tickets
         set status = r.status, description = r.descr, updated_at = now(),
             done_at = case when r.status = 'erledigt' then coalesce(done_at, now()) else null end
       where parent_id = v_parent and title = r.title;
    end loop;
  end if;

  -- ---------------------------------------------------------------
  -- 3. Neues Ticket: KI-Ticket-Assistent (+ Unteraufgaben)
  -- ---------------------------------------------------------------
  v_ki := (select id from public.it_tickets where series = 'WICH' and parent_id is null and title = 'KI-Ticket-Assistent');
  if v_ki is null then
    insert into public.it_tickets (series, title, description, priority, status, reporter, assignee, reviewer, created_by)
    values ('WICH', 'KI-Ticket-Assistent',
      E'Die KI hilft bei Problemen, bevor ein Ticket entsteht, legt Tickets im Gespräch an und lernt aus jeder Lösung.\n\nAblauf:\n1. Jemand beschreibt der KI sein Problem.\n2. Die KI sucht nur in unserem Wiki und in bereits gelösten Tickets. Gibt es eine Lösung, zeigt sie sie – kein Ticket nötig.\n3. Weiß die KI es nicht, fragt sie die nötigen Angaben ab und legt das passende Ticket an (IT, Aufgabe, Entwicklung).\n4. Auf dem IT-Board schlägt die KI mögliche Lösungen vor.\n5. Beim Erledigen werden Ursache und Lösung festgehalten – sie landen auf der Wiki-Seite „Bekannte Probleme und Lösungen“. Beim nächsten Mal kennt die KI die Antwort.\n\nTechnik: Werkzeuge (Tool-Calling) im bestehenden KI-Chat, z. B. „Lösung suchen“, „Ticket anlegen“. LangGraph nur, falls nötig.',
      'normal', 'neu', v_caleb, v_caleb, v_niclas, v_caleb)
    returning id into v_ki;
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v_ki, v_caleb, 'created', 'neu');
  end if;

  for r in select * from (values
    (1, 'Antworten aus Wiki und gelösten Tickets',
     E'Die KI beantwortet Probleme nur aus unserem Wiki und aus erledigten Tickets mit festgehaltener Lösung – nie aus allgemeinem Wissen. Gibt es eine Lösung, zeigt sie sie mit Link und schlägt kein Ticket vor.'),
    (2, 'Ticket im Gespräch anlegen',
     E'Weiß die KI keine Lösung, fragt sie die nötigen Angaben ab (Art: IT, Aufgabe, Entwicklung; was ist passiert, seit wann, wer ist betroffen, Kontaktperson, Priorität, Screenshot) und legt das Ticket an. Auch „Erstelle eine Aufgabe für …“ für Kolleg:innen. Nur mit Bestätigung der Person.'),
    (3, 'KI-Hilfe auf dem IT-Board',
     E'Auf jedem Ticket: „KI fragen“ – Vorschläge aus ähnlichen gelösten Tickets und dem Wiki, mit Quellen.'),
    (4, 'Lösungs-Gedächtnis',
     E'Beim Erledigen eines Tickets: Ursache und Lösung festhalten (Pflichtfeld bei IT-Tickets). Daraus entsteht automatisch die Wiki-Seite „Bekannte Probleme und Lösungen“, die die KI nutzt.'),
    (5, 'Screenshots verstehen',
     E'Die KI liest angehängte Screenshots (z. B. eine Fehlermeldung aus dem Snipping Tool) und nutzt sie für Lösung und Ticket.'),
    (6, 'Doku und Abnahme',
     E'- Doku aktualisieren (npm run doku:sync)\n- Demo mit Niclas\n- Freigabe, Merge in main')
  ) x(n, title, descr) loop
    if not exists (select 1 from public.it_tickets where parent_id = v_ki and title = r.title) then
      insert into public.it_tickets (series, parent_id, title, description, priority, status, reporter, assignee, created_by)
      values ('WICH', v_ki, r.title, r.descr, 'normal', 'neu', v_caleb, v_caleb, v_caleb);
    end if;
  end loop;

  -- Verlauf: „angelegt“ für alle neuen Unteraufgaben
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
  select t.id, v_caleb, 'created', t.status
    from public.it_tickets t
   where t.parent_id is not null and t.series = 'WICH'
     and not exists (select 1 from public.it_ticket_events e where e.ticket_id = t.id);
end;
$$;
