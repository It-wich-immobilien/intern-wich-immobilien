-- =====================================================================
-- 0035 – Tabellenrechte wie in wich-dev (für neue Supabase-Projekte)
-- =====================================================================
-- Warum: Neue Supabase-Projekte (z. B. wich-prod, angelegt 23.11.2026) geben den Rollen
-- anon/authenticated/service_role NICHT mehr automatisch Rechte auf neue Tabellen.
-- wich-dev ist älter und hat sie automatisch bekommen; unsere Migrationen 0001–0030 haben sich darauf verlassen.
-- Folge in wich-prod: Funktionen (z. B. is_admin) gingen, direktes Lesen aus Tabellen nicht
-- (kein Name, keine Rollen, keine Objekte; die onOffice-Kopie blieb hängen).
--
-- Diese Migration stellt GENAU die Rechte her, die wich-dev am 25.11.2026 hatte (ausgelesen mit
-- aclexplode, siehe doku). Auch die bewusst entzogenen Rechte bleiben entzogen (z. B. anon hat keinen
-- Zugriff auf profiles, user_roles, pages, audit_log). Welche ZEILEN jemand sieht, entscheidet weiterhin RLS.
-- In wich-dev ändert sie nichts (dort sind die Rechte schon so).
-- user_prefs (0034) bleibt unverändert – die Rechte setzt 0034 selbst.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- =====================================================================

-- 0. Sicherheitsprüfung: Jede Tabelle in public muss RLS eingeschaltet haben – sonst Abbruch.
do $$
declare v text;
begin
  select string_agg(c.relname, ', ') into v
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if v is not null then
    raise exception 'Abbruch: Tabellen ohne RLS: %', v;
  end if;
end $$;

-- 1. Tabellen und Zähler: für die drei Rollen erst alles entfernen, dann genau den Stand von wich-dev setzen.
--    Fehlt eine Tabelle (z. B. in einer Test-Datenbank), wird sie übersprungen.
do $$
declare
  r record;
  v_done text[] := '{}';
begin
  for r in select * from (values
    ('table', 'ai_chats', 'anon', 'all'),
    ('table', 'ai_chats', 'authenticated', 'all'),
    ('table', 'ai_chats', 'service_role', 'all'),
    ('table', 'ai_messages', 'anon', 'all'),
    ('table', 'ai_messages', 'authenticated', 'all'),
    ('table', 'ai_messages', 'service_role', 'all'),
    ('table', 'ai_usage', 'anon', 'all'),
    ('table', 'ai_usage', 'authenticated', 'all'),
    ('table', 'ai_usage', 'service_role', 'all'),
    ('table', 'allowed_emails', 'authenticated', 'all'),
    ('table', 'allowed_emails', 'service_role', 'all'),
    ('table', 'app_settings', 'anon', 'all'),
    ('table', 'app_settings', 'authenticated', 'all'),
    ('table', 'app_settings', 'service_role', 'all'),
    ('table', 'audit_log', 'authenticated', 'all'),
    ('table', 'audit_log', 'service_role', 'all'),
    ('table', 'it_ticket_comments', 'anon', 'all'),
    ('table', 'it_ticket_comments', 'authenticated', 'all'),
    ('table', 'it_ticket_comments', 'service_role', 'all'),
    ('table', 'it_ticket_commits', 'service_role', 'all'),
    ('table', 'it_ticket_events', 'anon', 'all'),
    ('table', 'it_ticket_events', 'authenticated', 'all'),
    ('table', 'it_ticket_events', 'service_role', 'all'),
    ('table', 'it_ticket_files', 'anon', 'all'),
    ('table', 'it_ticket_files', 'authenticated', 'all'),
    ('table', 'it_ticket_files', 'service_role', 'all'),
    ('table', 'it_ticket_participants', 'anon', 'all'),
    ('table', 'it_ticket_participants', 'authenticated', 'all'),
    ('table', 'it_ticket_participants', 'service_role', 'all'),
    ('table', 'it_tickets', 'anon', 'all'),
    ('table', 'it_tickets', 'authenticated', 'all'),
    ('table', 'it_tickets', 'service_role', 'all'),
    ('table', 'notifications', 'anon', 'all'),
    ('table', 'notifications', 'authenticated', 'all'),
    ('table', 'notifications', 'service_role', 'all'),
    ('table', 'onoffice_appointments', 'anon', 'all'),
    ('table', 'onoffice_appointments', 'authenticated', 'all'),
    ('table', 'onoffice_appointments', 'service_role', 'all'),
    ('table', 'onoffice_estates', 'anon', 'all'),
    ('table', 'onoffice_estates', 'authenticated', 'all'),
    ('table', 'onoffice_estates', 'service_role', 'all'),
    ('table', 'onoffice_sync', 'anon', 'all'),
    ('table', 'onoffice_sync', 'authenticated', 'all'),
    ('table', 'onoffice_sync', 'service_role', 'all'),
    ('table', 'onoffice_users', 'anon', 'all'),
    ('table', 'onoffice_users', 'authenticated', 'all'),
    ('table', 'onoffice_users', 'service_role', 'all'),
    ('table', 'page_access', 'authenticated', 'all'),
    ('table', 'page_access', 'service_role', 'all'),
    ('table', 'page_change_requests', 'authenticated', 'all'),
    ('table', 'page_change_requests', 'service_role', 'all'),
    ('table', 'page_editors', 'authenticated', 'all'),
    ('table', 'page_editors', 'service_role', 'all'),
    ('table', 'page_redirects', 'anon', 'all'),
    ('table', 'page_redirects', 'authenticated', 'all'),
    ('table', 'page_redirects', 'service_role', 'all'),
    ('table', 'page_versions', 'authenticated', 'all'),
    ('table', 'page_versions', 'service_role', 'all'),
    ('table', 'pages', 'authenticated', 'all'),
    ('table', 'pages', 'service_role', 'all'),
    ('table', 'profiles', 'authenticated', 'all'),
    ('table', 'profiles', 'service_role', 'all'),
    ('table', 'roles', 'authenticated', 'all'),
    ('table', 'roles', 'service_role', 'all'),
    ('table', 'user_notes', 'anon', 'all'),
    ('table', 'user_notes', 'authenticated', 'all'),
    ('table', 'user_notes', 'service_role', 'all'),
    ('table', 'user_roles', 'authenticated', 'all'),
    ('table', 'user_roles', 'service_role', 'all'),
    ('table', 'it_ticket_commits', 'authenticated', 'select'),
    ('sequence', 'ai_messages_id_seq', 'anon', 'select, update, usage'),
    ('sequence', 'ai_messages_id_seq', 'authenticated', 'select, update, usage'),
    ('sequence', 'ai_messages_id_seq', 'service_role', 'select, update, usage'),
    ('sequence', 'audit_log_id_seq', 'anon', 'select, update, usage'),
    ('sequence', 'audit_log_id_seq', 'authenticated', 'select, update, usage'),
    ('sequence', 'audit_log_id_seq', 'service_role', 'select, update, usage'),
    ('sequence', 'it_ticket_events_id_seq', 'anon', 'select, update, usage'),
    ('sequence', 'it_ticket_events_id_seq', 'authenticated', 'select, update, usage'),
    ('sequence', 'it_ticket_events_id_seq', 'service_role', 'select, update, usage'),
    ('sequence', 'page_access_id_seq', 'anon', 'select, update, usage'),
    ('sequence', 'page_access_id_seq', 'authenticated', 'select, update, usage'),
    ('sequence', 'page_access_id_seq', 'service_role', 'select, update, usage'),
    ('sequence', 'page_versions_id_seq', 'anon', 'select, update, usage'),
    ('sequence', 'page_versions_id_seq', 'authenticated', 'select, update, usage'),
    ('sequence', 'page_versions_id_seq', 'service_role', 'select, update, usage')
  ) as t(kind, name, role, privs)
  loop
    if to_regclass('public.' || r.name) is null then
      continue;
    end if;
    if not (r.kind || ':' || r.name = any (v_done)) then
      execute format('revoke all on %s public.%I from anon, authenticated, service_role', r.kind, r.name);
      v_done := v_done || (r.kind || ':' || r.name);
    end if;
    execute format('grant %s on %s public.%I to %I', r.privs, r.kind, r.name, r.role);
  end loop;
end $$;

-- 3. Künftige Tabellen und Zähler: so wie in wich-dev automatisch freigeben (dann verhalten sich
--    wich-dev und wich-prod bei neuen Migrationen gleich). Rechte entziehen, wo nötig, weiterhin
--    in der jeweiligen Migration (wie bisher, z. B. 0031).
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant usage, select, update on sequences to anon, authenticated, service_role;

-- 4. Hängende onOffice-Kopie freigeben (lief ohne Rechte los und konnte "fertig" nicht speichern)
do $$
begin
  if to_regclass('public.onoffice_sync') is not null then
    update public.onoffice_sync set running_since = null where id = 1;
  end if;
end $$;
