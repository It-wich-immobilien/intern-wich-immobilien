-- =====================================================================
-- intern-wich-immobilien – WICH-3.3 IT-Tickets und eigenes Board
--
--  * Zwei Nummernkreise:  WICH-x = eigene Entwicklungs-Tickets (nur Admins legen an)
--                          IT-x   = gemeldete Probleme („Problem melden“, alle)
--  * Status: neu → in_arbeit → wartet → erledigt   ·  Priorität: niedrig / normal / hoch / dringend
--  * Sichtbar: Admins alles (Board). Wer ein Problem meldet, sieht seine eigenen IT-Tickets
--    (Status, Kommentare, Verlauf) und kann antworten.
--  * Vollständiger Verlauf (it_ticket_events): jede Statusänderung, jeder Kommentar, jede Datei –
--    Grundlage, damit die KI später daraus lernt.
--  * Screenshots/PDFs im privaten Bucket „ticket-files“ (10 MB), nie überschrieben/gelöscht.
--  * „Ansicht als …“: Im Testmodus (act_as_mode = full) dürfen Admins im Namen einer anderen Person
--    melden/kommentieren. Gespeichert wird beides: wer es war (Caleb) und für wen (Andreas).
--  * Benachrichtigungen 🔔: neues Ticket → Admins (dringend zusätzlich per E-Mail),
--    Status/Kommentar → meldende Person bzw. Admins.
--  * Vorbelegt: WICH-1 … WICH-4 (die bestehenden Tickets).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0015.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------
create table if not exists public.it_tickets (
  id          uuid primary key default gen_random_uuid(),
  series      text not null check (series in ('WICH', 'IT')),
  number      int  not null,
  key         text generated always as (series || '-' || number) stored,
  title       text not null check (length(trim(title)) between 1 and 200),
  description text not null default '',
  category    text check (category in ('anmeldung', 'wiki', 'ki_chat', 'onoffice', 'geraet', 'email', 'sonstiges')),
  answers     jsonb not null default '{}'::jsonb,         -- geführte Fragen aus „Problem melden“
  priority    text not null default 'normal' check (priority in ('niedrig', 'normal', 'hoch', 'dringend')),
  status      text not null default 'neu' check (status in ('neu', 'in_arbeit', 'wartet', 'erledigt')),
  reporter    uuid references public.profiles (id) on delete set null,   -- für wen (wer meldet)
  created_by  uuid references public.profiles (id) on delete set null,   -- wer es wirklich angelegt hat
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  done_at     timestamptz,
  unique (series, number)
);
create unique index if not exists it_tickets_key_idx on public.it_tickets (key);
create index if not exists it_tickets_reporter_idx on public.it_tickets (reporter, created_at desc);

create table if not exists public.it_ticket_comments (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.it_tickets (id) on delete cascade,
  author     uuid references public.profiles (id) on delete set null,     -- wer angezeigt wird
  acted_by   uuid references public.profiles (id) on delete set null,     -- wer es wirklich war
  body       text not null check (length(trim(body)) between 1 and 10000),
  created_at timestamptz not null default now()
);
create index if not exists it_ticket_comments_idx on public.it_ticket_comments (ticket_id, created_at);

create table if not exists public.it_ticket_files (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.it_tickets (id) on delete cascade,
  path        text not null unique,             -- <ticket-id>/<uuid>.<ext> im Bucket ticket-files
  name        text not null,                    -- Originalname (nur Anzeige)
  mime        text,
  size        int,
  uploaded_by uuid references public.profiles (id) on delete set null,
  acted_by    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.it_ticket_events (
  id        bigserial primary key,
  ticket_id uuid not null references public.it_tickets (id) on delete cascade,
  actor     uuid references public.profiles (id) on delete set null,      -- wer es wirklich war
  as_user   uuid references public.profiles (id) on delete set null,      -- im Namen von (Ansicht als …)
  kind      text not null check (kind in ('created', 'status', 'priority', 'title', 'description', 'comment', 'file')),
  old_value text,
  new_value text,
  at        timestamptz not null default now()
);
create index if not exists it_ticket_events_idx on public.it_ticket_events (ticket_id, id);

-- Nummer automatisch: WICH-5, WICH-6 … / IT-1, IT-2 …
create or replace function public.it_tickets_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.number is null then
    perform pg_advisory_xact_lock(hashtext('it_tickets_' || new.series));
    select coalesce(max(number), 0) + 1 into new.number from public.it_tickets where series = new.series;
  end if;
  return new;
end;
$$;
drop trigger if exists it_tickets_number on public.it_tickets;
create trigger it_tickets_number before insert on public.it_tickets
  for each row execute function public.it_tickets_number();

-- ---------------------------------------------------------------------
-- 2. Wer darf was sehen?
-- ---------------------------------------------------------------------
create or replace function public.can_view_ticket(p_ticket uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.jwt() ->> 'aal') = 'aal2' and exists (
    select 1 from public.it_tickets t
     where t.id = p_ticket
       and (public.is_admin() or (t.series = 'IT' and t.reporter = auth.uid()))
  );
$$;

alter table public.it_tickets         enable row level security;
alter table public.it_ticket_comments enable row level security;
alter table public.it_ticket_files    enable row level security;
alter table public.it_ticket_events   enable row level security;

do $$
declare tbl text;
begin
  foreach tbl in array array['it_tickets', 'it_ticket_comments', 'it_ticket_files', 'it_ticket_events'] loop
    execute format('drop policy if exists %1$s_mfa on public.%1$s', tbl);
    execute format('create policy %1$s_mfa on public.%1$s as restrictive for all to authenticated
                      using ((auth.jwt() ->> ''aal'') = ''aal2'') with check ((auth.jwt() ->> ''aal'') = ''aal2'')', tbl);
    execute format('drop policy if exists %1$s_read on public.%1$s', tbl);
  end loop;
end;
$$;
create policy it_tickets_read on public.it_tickets for select to authenticated
  using ((select public.is_admin()) or (series = 'IT' and reporter = (select auth.uid())));
create policy it_ticket_comments_read on public.it_ticket_comments for select to authenticated
  using (public.can_view_ticket(ticket_id));
create policy it_ticket_files_read on public.it_ticket_files for select to authenticated
  using (public.can_view_ticket(ticket_id));
create policy it_ticket_events_read on public.it_ticket_events for select to authenticated
  using (public.can_view_ticket(ticket_id));
-- Schreiben nur über die Funktionen unten

-- ---------------------------------------------------------------------
-- 3. Dateien (Screenshots, PDFs)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ticket-files', 'ticket-files', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

create or replace function public.ticket_file_name_ok(p_name text)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|jpeg|webp|gif|pdf)$';
$$;

create or replace function public.ticket_can_read_file(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.ticket_file_name_ok(p_name) then
    return false;
  end if;
  return public.can_view_ticket(split_part(p_name, '/', 1)::uuid);
end;
$$;

drop policy if exists ticket_files_mfa on storage.objects;
create policy ticket_files_mfa on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'ticket-files' or (auth.jwt() ->> 'aal') = 'aal2')
  with check (bucket_id <> 'ticket-files' or (auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists ticket_files_read on storage.objects;
create policy ticket_files_read on storage.objects for select to authenticated
  using (bucket_id = 'ticket-files' and public.ticket_can_read_file(name));
drop policy if exists ticket_files_upload on storage.objects;
create policy ticket_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'ticket-files' and public.ticket_can_read_file(name));
-- Kein Überschreiben, kein Löschen

-- ---------------------------------------------------------------------
-- 4. Benachrichtigungen: Ticket-Arten
-- ---------------------------------------------------------------------
alter table public.notifications add column if not exists ticket_id uuid references public.it_tickets (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment'));

create or replace function public.notify_ticket(p_users uuid[], p_kind text, p_ticket uuid, p_actor uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select distinct u, p_kind, p_ticket, (select t.key || ' ' || t.title from public.it_tickets t where t.id = p_ticket), p_actor
    from unnest(p_users) u
    join public.profiles pr on pr.id = u and pr.is_active and not pr.is_test
   where u is distinct from p_actor;
$$;

create or replace function public.active_admin_ids()
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct ur.user_id), '{}')
    from public.user_roles ur join public.profiles pr on pr.id = ur.user_id
   where ur.role = 'admin' and pr.is_active;
$$;
revoke execute on function public.notify_ticket(uuid[], text, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.active_admin_ids() from public, anon, authenticated;

-- E-Mails nur für dringende neue Tickets; nur die Person, die das Ticket gerade angelegt hat, darf sie abholen
create or replace function public.notifications_take_ticket_emails(p_ticket uuid)
returns table (email text, full_name text, kind text, title text)
language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not exists (
    select 1 from public.it_tickets t where t.id = p_ticket and t.created_by = auth.uid() and t.priority = 'dringend'
  ) then
    return;
  end if;
  return query
    with taken as (
      update public.notifications n set emailed_at = now()
       where n.ticket_id = p_ticket and n.kind = 'ticket_new' and n.emailed_at is null
      returning n.user_id, n.kind, n.title
    )
    select pr.email::text, pr.full_name::text, t.kind, t.title
      from taken t join public.profiles pr on pr.id = t.user_id
     where pr.is_active;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Funktionen zum Schreiben
-- ---------------------------------------------------------------------
-- Für wen handelt die angemeldete Person? (sich selbst, oder im Testmodus jemand anderes)
create or replace function public.it_actor(p_as uuid)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or auth.uid() is null then
    raise exception 'not allowed';
  end if;
  if p_as is null or p_as = auth.uid() then
    return auth.uid();
  end if;
  if not public.act_as_allowed() then
    raise exception 'act as not allowed';
  end if;
  if not exists (select 1 from public.profiles where id = p_as and is_active) then
    raise exception 'unknown person';
  end if;
  return p_as;
end;
$$;

-- Protokoll fürs Admin-Dashboard (mit „im Namen von“)
create or replace function public.it_log(p_action text, p_ticket uuid, p_as uuid, p_details jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor, action, entity, entity_id, details)
  select auth.uid(), p_action, 'it_tickets', t.key,
         p_details || jsonb_build_object('key', t.key, 'title', t.title,
                                         'as_user', case when p_as is distinct from auth.uid() then p_as end)
    from public.it_tickets t where t.id = p_ticket;
$$;
revoke execute on function public.it_log(text, uuid, uuid, jsonb) from public, anon, authenticated;

-- „Problem melden“ (alle)
create or replace function public.it_report(
  p_title text, p_description text, p_category text, p_answers jsonb, p_priority text, p_as uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v public.it_tickets;
begin
  insert into public.it_tickets (series, title, description, category, answers, priority, reporter, created_by)
  values ('IT', trim(p_title), coalesce(p_description, ''), p_category, coalesce(p_answers, '{}'::jsonb),
          coalesce(p_priority, 'normal'), v_who, auth.uid())
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v.priority);
  perform public.notify_ticket(public.active_admin_ids(), 'ticket_new', v.id, auth.uid());
  perform public.it_log('ticket_report', v.id, v_who);
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

-- Eigenes Entwicklungs-Ticket WICH-x (nur Admins)
create or replace function public.it_create(p_title text, p_description text, p_priority text, p_status text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.it_tickets;
begin
  perform public.require_admin_aal2();
  insert into public.it_tickets (series, title, description, priority, status, reporter, created_by, done_at)
  values ('WICH', trim(p_title), coalesce(p_description, ''), coalesce(p_priority, 'normal'), coalesce(p_status, 'neu'),
          auth.uid(), auth.uid(), case when p_status = 'erledigt' then now() end)
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v.id, auth.uid(), 'created', v.status);
  perform public.it_log('ticket_create', v.id, auth.uid());
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;

-- Ändern (nur Admins): null = unverändert
create or replace function public.it_update(
  p_ticket uuid, p_status text default null, p_priority text default null,
  p_title text default null, p_description text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.it_tickets;
  n public.it_tickets;
begin
  perform public.require_admin_aal2();
  select * into o from public.it_tickets where id = p_ticket for update;
  if o.id is null then
    raise exception 'unknown ticket';
  end if;
  update public.it_tickets set
    status      = coalesce(p_status, status),
    priority    = coalesce(p_priority, priority),
    title       = coalesce(nullif(trim(p_title), ''), title),
    description = coalesce(p_description, description),
    done_at     = case when coalesce(p_status, status) = 'erledigt' then coalesce(done_at, now()) else null end,
    updated_at  = now()
  where id = p_ticket
  returning * into n;

  insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
  select p_ticket, auth.uid(), x.kind, x.o, x.n
    from (values ('status', o.status, n.status), ('priority', o.priority, n.priority),
                 ('title', o.title, n.title), ('description', null, case when o.description <> n.description then '…' end)) x(kind, o, n)
   where x.n is not null and x.o is distinct from x.n;

  if o.status is distinct from n.status then
    if n.series = 'IT' then
      perform public.notify_ticket(array[n.reporter], 'ticket_status', p_ticket, auth.uid());
    end if;
    perform public.it_log('ticket_status', p_ticket, auth.uid(), jsonb_build_object('from', o.status, 'to', n.status));
  elsif o.priority is distinct from n.priority or o.title is distinct from n.title or o.description is distinct from n.description then
    perform public.it_log('ticket_edit', p_ticket, auth.uid());
  end if;
end;
$$;

-- Kommentar (wer das Ticket sehen darf)
create or replace function public.it_comment(p_ticket uuid, p_body text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  t public.it_tickets;
begin
  select * into t from public.it_tickets where id = p_ticket;
  if t.id is null or not public.can_view_ticket(p_ticket)
     or (v_who <> auth.uid() and not (t.reporter = v_who)) then
    raise exception 'not allowed';
  end if;
  insert into public.it_ticket_comments (ticket_id, author, acted_by, body)
  values (p_ticket, v_who, nullif(auth.uid(), v_who), trim(p_body));
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'comment', left(trim(p_body), 200));
  update public.it_tickets set updated_at = now() where id = p_ticket;
  -- Meldende Person schreibt → Admins; sonst → meldende Person
  if v_who = t.reporter then
    perform public.notify_ticket(public.active_admin_ids(), 'ticket_comment', p_ticket, auth.uid());
  elsif t.series = 'IT' then
    perform public.notify_ticket(array[t.reporter], 'ticket_comment', p_ticket, auth.uid());
  end if;
  perform public.it_log('ticket_comment', p_ticket, v_who);
end;
$$;

-- Datei registrieren (nach dem Hochladen in den Bucket)
create or replace function public.it_add_file(p_ticket uuid, p_path text, p_name text, p_mime text, p_size int, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  if not public.can_view_ticket(p_ticket) or split_part(p_path, '/', 1) <> p_ticket::text
     or not public.ticket_file_name_ok(p_path)
     or not exists (select 1 from storage.objects o where o.bucket_id = 'ticket-files' and o.name = p_path) then
    raise exception 'not allowed';
  end if;
  insert into public.it_ticket_files (ticket_id, path, name, mime, size, uploaded_by, acted_by)
  values (p_ticket, p_path, left(coalesce(nullif(trim(p_name), ''), 'Datei'), 200), p_mime, p_size, v_who, nullif(auth.uid(), v_who));
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'file', left(p_name, 200));
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'can_view_ticket(uuid)', 'ticket_can_read_file(text)', 'notifications_take_ticket_emails(uuid)', 'it_actor(uuid)',
    'it_report(text, text, text, jsonb, text, uuid)', 'it_create(text, text, text, text)',
    'it_update(uuid, text, text, text, text)', 'it_comment(uuid, text, uuid)',
    'it_add_file(uuid, text, text, text, int, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Admin-Aktivitäten: Tickets mit „im Namen von“ (Person = details.as_user)
-- ---------------------------------------------------------------------
create or replace function public.admin_activity(p_user uuid default null, p_before bigint default null, p_limit int default 50)
returns table (id bigint, at timestamptz, actor uuid, actor_name text, action text, entity text, entity_id text,
               old_data jsonb, new_data jsonb, details jsonb, page_title text, page_path text, page_hidden boolean,
               subject_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    with log as (
      select a.*,
             case
               when a.entity = 'pages' then nullif(coalesce(a.new_data ->> 'id', a.old_data ->> 'id'), '')::uuid
               when a.entity in ('page_access', 'page_editors') then nullif(coalesce(a.new_data ->> 'page_id', a.old_data ->> 'page_id'), '')::uuid
               when a.entity = 'page_change_requests' then nullif(coalesce(a.new_data ->> 'page_id', a.new_data ->> 'parent_id', a.old_data ->> 'page_id', a.old_data ->> 'parent_id'), '')::uuid
             end as page_ref,
             case
               when a.entity in ('user_roles') then nullif(coalesce(a.new_data ->> 'user_id', a.old_data ->> 'user_id'), '')::uuid
               when a.entity = 'profiles' then nullif(coalesce(a.new_data ->> 'id', a.old_data ->> 'id', a.details ->> 'user'), '')::uuid
               when a.entity = 'page_access' then nullif(coalesce(a.new_data ->> 'user_id', a.old_data ->> 'user_id'), '')::uuid
               when a.entity = 'it_tickets' then nullif(a.details ->> 'as_user', '')::uuid
             end as subject_ref
        from public.audit_log a
       where (p_user is null or a.actor = p_user)
         and (p_before is null or a.id < p_before)
         and a.entity not in ('ai_chats', 'ai_messages', 'ai_usage', 'notifications')
       order by a.id desc
       limit least(greatest(coalesce(p_limit, 50), 1), 200)
    )
    select l.id, l.at, l.actor,
           (select coalesce(pr.full_name, pr.email) from public.profiles pr where pr.id = l.actor),
           l.action, l.entity, l.entity_id,
           case when vis.hidden then null else l.old_data end,
           case when vis.hidden then null else l.new_data end,
           case when vis.hidden then null else l.details end,
           case when not vis.hidden then pg.title end,
           case when not vis.hidden then pg.path end,
           vis.hidden,
           case when vis.hidden then null else (select coalesce(pr.full_name, pr.email) from public.profiles pr where pr.id = l.subject_ref) end
      from log l
      left join public.pages pg on pg.id = l.page_ref
      cross join lateral (
        select coalesce(
          (l.page_ref is not null and pg.id is not null and not public.can_view_page(pg.id))
          or coalesce((l.new_data ->> 'confidential')::boolean, false)
          or coalesce((l.old_data ->> 'confidential')::boolean, false), false) as hidden
      ) vis
     order by l.id desc;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Die bestehenden Tickets WICH-1 … WICH-4
-- ---------------------------------------------------------------------
do $$
declare
  v_me uuid := coalesce(
    (select id from public.profiles where email = 'james@wich-immobilien.de'),
    (select ur.user_id from public.user_roles ur where ur.role = 'admin' limit 1));
begin
  insert into public.it_tickets (series, number, title, description, priority, status, reporter, created_by, created_at, done_at)
  values
    ('WICH', 1, 'Dokumentationsplattform',
     'Wiki mit Seitenbaum, Bearbeiten/Vorschlagen/Freigeben, Zugriff und 🔒 Bereiche, Dateien und Zeichnungen, Suche, Benachrichtigungen, KI-Chat mit Sprache, Admin-Dashboard. Freigegeben von Niclas am 19.11.2026, in main gemergt. Offen: WICH-1.4 (Anleitung, Abnahme, Livegang).',
     'normal', 'erledigt', v_me, v_me, '2026-11-17 09:00+01', '2026-11-19 12:00+01'),
    ('WICH', 2, 'Rollenorganigramm',
     'Neues Organigramm mit 162 Rollen (Geschäftsführung + 9 Abteilungen). Wiki folgt der Struktur, alle Rollen als Seiten aus einer Vorlage. Zuerst Marketing & Marke. Wartet auf weitere Unterlagen von Niclas.',
     'normal', 'wartet', v_me, v_me, '2026-11-19 10:00+01', null),
    ('WICH', 3, 'Ticketsystem',
     'Aufgaben und IT-Tickets für alle, „Mein Tag“-Dashboards je Rolle, onOffice nur lesend. Reihenfolge: 3.1 Grundgerüst → 3.3 IT-Board → 3.2 Aufgaben → 3.4 onOffice → 3.5 Dashboards → 3.6 Doku.',
     'hoch', 'in_arbeit', v_me, v_me, '2026-11-19 11:00+01', null),
    ('WICH', 4, 'onOffice-Anbindung',
     'E-Mails, kompletter Verlauf je Objekt und Antworten aus Wich Immobilien Intern. Nach WICH-3.',
     'normal', 'neu', v_me, v_me, '2026-11-19 11:00+01', null)
  on conflict (series, number) do nothing;

  insert into public.it_ticket_events (ticket_id, actor, kind, new_value, at)
  select t.id, v_me, 'created', t.status, t.created_at
    from public.it_tickets t
   where t.series = 'WICH' and t.number between 1 and 4
     and not exists (select 1 from public.it_ticket_events e where e.ticket_id = t.id);
end;
$$;
