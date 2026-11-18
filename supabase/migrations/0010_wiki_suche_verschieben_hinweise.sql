-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 Update 7: Suche, Seiten verschieben, Benachrichtigungen
--
--  1. SUCHE  wiki_search(text): Titel + Inhalt (deutsch, Wortanfänge), nur Seiten, die die Person
--     sehen darf (läuft mit ihren Rechten – vertrauliche Bereiche 🔒 inklusive).
--  2. VERSCHIEBEN  wiki_move_page(): Admins (in 🔒 Bereichen: Mitglieder) verschieben Seiten oder
--     ändern die Reihenfolge. Alte Adressen leiten weiter (page_redirects).
--  3. BENACHRICHTIGUNGEN  notifications: neuer Vorschlag → Admins; freigegeben/abgelehnt → Verfasser:in;
--     Doku-Konflikt → Admins. Anzeige in der App (🔔), E-Mail verschickt die App.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0009.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Suche
-- ---------------------------------------------------------------------
-- "verkauf prov" → 'verkauf':* & 'prov':*   (jedes Wort, auch Wortanfänge)
create or replace function public.wiki_search_query(p_q text)
returns tsquery
language sql immutable set search_path = ''
as $$
  select case when count(*) = 0 then null
    else to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' & '))
  end
  from (
    select lower(w) as w
      from regexp_split_to_table(coalesce(p_q, ''), '[^[:alnum:]äöüÄÖÜß]+') w
     where length(w) >= 2
     limit 8
  ) words;
$$;

-- Treffer mit Textausschnitt. SECURITY INVOKER: die Zugriffsregeln der Person gelten.
create or replace function public.wiki_search(p_q text)
returns table (id uuid, path text, title text, snippet text, rank real)
language sql stable security invoker set search_path = ''
as $$
  with q as (
    select public.wiki_search_query(p_q) as simple_q,
           (select to_tsquery('german', string_agg(quote_literal(lower(w)) || ':*', ' & '))
              from regexp_split_to_table(coalesce(p_q, ''), '[^[:alnum:]äöüÄÖÜß]+') w
             where length(w) >= 2) as german_q
  )
  select p.id, p.path, p.title,
         ts_headline('german',
                     regexp_replace(regexp_replace(p.content_md, '\(/wiki/[^)]*\)', ' ', 'g'), '[#*_`>|\[\]()!\s-]+', ' ', 'g'),
                     coalesce(q.german_q, q.simple_q),
                     'StartSel=⟦, StopSel=⟧, MaxFragments=2, MaxWords=24, MinWords=8, FragmentDelimiter= … ') as snippet,
         (ts_rank(p.search, coalesce(q.german_q, q.simple_q))
           + case when p.title ilike '%' || p_q || '%' then 1 else 0 end)::real as rank
    from public.pages p, q
   where q.simple_q is not null
     and p.status = 'published'
     and (p.search @@ q.german_q
          or to_tsvector('simple', p.title || ' ' || p.content_md) @@ q.simple_q)
   order by rank desc, p.title
   limit 30;
$$;

revoke execute on function public.wiki_search(text) from public, anon;
grant  execute on function public.wiki_search(text) to authenticated;


-- ---------------------------------------------------------------------
-- 2. Verschieben + Weiterleitungen
-- ---------------------------------------------------------------------
create table if not exists public.page_redirects (
  old_path   text primary key,
  page_id    uuid not null references public.pages (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.page_redirects enable row level security;

drop policy if exists page_redirects_mfa on public.page_redirects;
create policy page_redirects_mfa on public.page_redirects as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists page_redirects_read on public.page_redirects;
create policy page_redirects_read on public.page_redirects for select to authenticated
  using (public.can_view_page(page_id));
-- Schreiben nur über wiki_move_page()

-- Nur Reihenfolge/Ort geändert? Dann gilt die Seite nicht als "bearbeitet"
create or replace function public.pages_touch()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.title is not distinct from old.title
     and new.content_md is not distinct from old.content_md
     and new.content_json is not distinct from old.content_json
     and new.status is not distinct from old.status then
    return new;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(public.wiki_author(), new.updated_by);
  return new;
end;
$$;

-- p_page unter p_parent verschieben (null = oberste Ebene), vor p_before einsortieren (null = ans Ende)
create or replace function public.wiki_move_page(p_page uuid, p_parent uuid, p_before uuid default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_page public.pages;
  v_parent_path text;
  v_slug text;
  v_new_path text;
  v_ids uuid[];
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_page from public.pages where id = p_page for update;
  if v_page.id is null or not public.can_direct_edit(p_page) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_parent is null then
    if not public.is_admin() or public.page_vault_root(p_page) is not null then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  elsif not public.can_direct_edit(p_parent) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- nicht in sich selbst oder eine eigene Unterseite
  if p_parent is not null and exists (
    with recursive up as (
      select id, parent_id from public.pages where id = p_parent
      union all
      select p.id, p.parent_id from public.pages p join up on p.id = up.parent_id
    )
    select 1 from up where id = p_page
  ) then
    raise exception 'Eine Seite kann nicht in sich selbst verschoben werden';
  end if;
  if p_before is not null and not exists (
    select 1 from public.pages where id = p_before and parent_id is not distinct from p_parent and id <> p_page
  ) then
    p_before := null;
  end if;

  -- Neue Adresse
  v_slug := regexp_replace(v_page.path, '^.*/', '');
  if p_parent is not null then
    select path into v_parent_path from public.pages where id = p_parent;
    v_new_path := v_parent_path || '/' || v_slug;
  else
    v_new_path := v_slug;
  end if;

  if v_new_path <> v_page.path then
    if exists (select 1 from public.pages where path = v_new_path) then
      raise exception 'Unter dieser Seite gibt es schon eine Seite mit der Adresse %', v_new_path;
    end if;
    -- alte Adressen (Seite + alle Unterseiten) merken
    insert into public.page_redirects (old_path, page_id)
    select p.path, p.id from public.pages p
     where p.path = v_page.path or p.path like v_page.path || '/%'
    on conflict (old_path) do update set page_id = excluded.page_id, created_at = now();
    -- Adressen umschreiben (Unterseiten zuerst, damit "unique" nie verletzt wird)
    update public.pages
       set path = v_new_path || substr(path, length(v_page.path) + 1)
     where path like v_page.path || '/%';
  end if;

  update public.pages set parent_id = p_parent, path = v_new_path where id = p_page;
  -- Weiterleitungen, deren alte Adresse jetzt wieder eine echte Seite ist, entfernen
  delete from public.page_redirects r where exists (select 1 from public.pages p where p.path = r.old_path);

  -- Reihenfolge unter dem neuen Elternteil: 0, 1, 2 …
  select coalesce(array_agg(id order by position, title), '{}') into v_ids
    from public.pages where parent_id is not distinct from p_parent and id <> p_page;
  if p_before is null then
    v_ids := v_ids || p_page;
  else
    v_ids := v_ids[1:array_position(v_ids, p_before) - 1] || p_page || v_ids[array_position(v_ids, p_before):];
  end if;
  update public.pages p set position = array_position(v_ids, p.id) - 1
   where p.id = any (v_ids) and p.position is distinct from array_position(v_ids, p.id) - 1;

  return v_new_path;
end;
$$;

revoke execute on function public.wiki_move_page(uuid, uuid, uuid) from public, anon;
grant  execute on function public.wiki_move_page(uuid, uuid, uuid) to authenticated;

-- Doku-Update: findet verschobene Seiten über die alte Adresse
create or replace function public.wiki_doc_sync(
  p_path text, p_title text, p_md text,
  p_parent_path text default null, p_view_roles text[] default array['everyone']
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_page public.pages;
  v_parent uuid;
  v_id uuid;
  v_base int;
  v_cur int;
begin
  if auth.uid() is not null then
    perform public.require_admin_aal2();
  end if;

  select * into v_page from public.pages where path = p_path;
  if v_page.id is null then
    select p.* into v_page from public.page_redirects r join public.pages p on p.id = r.page_id where r.old_path = p_path;
  end if;

  if v_page.id is null then
    if p_parent_path is not null then
      select id into v_parent from public.pages where path = p_parent_path;
      if v_parent is null then
        select page_id into v_parent from public.page_redirects where old_path = p_parent_path;
      end if;
      if v_parent is null then
        return 'FEHLER – übergeordnete Seite fehlt: ' || p_path;
      end if;
      if public.page_vault_root(v_parent) is not null then
        return 'FEHLER – vertraulicher Bereich, nicht angelegt: ' || p_path;
      end if;
    end if;
    perform set_config('wiki.note', 'Doku-Update', true);
    perform set_config('wiki.docsync', 'on', true);
    insert into public.pages (parent_id, path, title, content_md, status, position)
    values (v_parent,
            case when v_parent is null then p_path
                 else (select path from public.pages where id = v_parent) || '/' || regexp_replace(p_path, '^.*/', '') end,
            p_title, p_md, 'published',
            coalesce((select max(position) + 1 from public.pages where parent_id is not distinct from v_parent), 0))
    returning id into v_id;
    perform public.wiki_reset_settings();
    insert into public.page_access (page_id, role) select v_id, unnest(p_view_roles) on conflict do nothing;
    return 'neu angelegt: ' || p_path;
  end if;

  if public.page_vault_root(v_page.id) is not null then
    return 'FEHLER – vertraulicher Bereich, nicht geändert: ' || p_path;
  end if;

  if v_page.title = p_title and v_page.content_md = p_md then
    return 'unverändert: ' || p_path;
  end if;

  select max(version) filter (where is_doc_sync), max(version)
    into v_base, v_cur
    from public.page_versions where page_id = v_page.id;

  if v_base is not null and v_base = v_cur then
    perform set_config('wiki.note', 'Doku-Update', true);
    perform set_config('wiki.docsync', 'on', true);
    update public.pages set title = p_title, content_md = p_md, content_json = null where id = v_page.id;
    perform public.wiki_reset_settings();
    return 'aktualisiert: ' || p_path;
  end if;

  update public.page_change_requests
     set status = 'withdrawn'
   where page_id = v_page.id and source = 'doc-sync' and status = 'pending';
  insert into public.page_change_requests (kind, page_id, title, content_md, base_updated_at, created_by, source)
  values ('edit', v_page.id, p_title, p_md, v_page.updated_at, null, 'doc-sync');
  return 'KONFLIKT – als Vorschlag in „Freigaben“: ' || p_path;
end;
$$;


-- ---------------------------------------------------------------------
-- 3. Benachrichtigungen
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('request_new', 'request_approved', 'request_rejected', 'docsync_conflict')),
  request_id  uuid references public.page_change_requests (id) on delete cascade,
  page_id     uuid references public.pages (id) on delete cascade,
  title       text not null,
  actor       uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  emailed_at  timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;

drop policy if exists notifications_mfa on public.notifications;
create policy notifications_mfa on public.notifications as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
-- Schreiben nur über die Funktionen unten (Trigger, als gelesen markieren)

-- Admins (aktive Konten mit Rolle admin)
create or replace function public.notify_admins(p_kind text, p_request uuid, p_page uuid, p_title text, p_except uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, kind, request_id, page_id, title, actor)
  select distinct ur.user_id, p_kind, p_request, p_page, p_title, p_except
    from public.user_roles ur join public.profiles pr on pr.id = ur.user_id
   where ur.role = 'admin' and pr.is_active
     and ur.user_id is distinct from p_except;
$$;
revoke execute on function public.notify_admins(text, uuid, uuid, text, uuid) from public, anon, authenticated;

create or replace function public.change_requests_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.notify_admins(
      case when new.source = 'doc-sync' then 'docsync_conflict' else 'request_new' end,
      new.id, coalesce(new.page_id, new.parent_id), new.title, new.created_by);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved', 'rejected')
        and new.created_by is not null and new.created_by is distinct from new.reviewed_by then
    insert into public.notifications (user_id, kind, request_id, page_id, title, actor)
    values (new.created_by,
            case when new.status = 'approved' then 'request_approved' else 'request_rejected' end,
            new.id, coalesce(new.result_page_id, new.page_id, new.parent_id), new.title, new.reviewed_by);
  end if;
  return null;
end;
$$;

drop trigger if exists change_requests_notify on public.page_change_requests;
create trigger change_requests_notify after insert or update on public.page_change_requests
  for each row execute function public.change_requests_notify();

-- Eigene Benachrichtigungen als gelesen markieren
create or replace function public.notifications_mark_read()
returns int
language sql security definer set search_path = ''
as $$
  with u as (
    update public.notifications set read_at = now()
     where user_id = auth.uid() and read_at is null and (auth.jwt() ->> 'aal') = 'aal2'
    returning 1
  ) select count(*)::int from u;
$$;
revoke execute on function public.notifications_mark_read() from public, anon;
grant  execute on function public.notifications_mark_read() to authenticated;

-- E-Mail-Versand: liefert die noch nicht gemailten Benachrichtigungen zu EINEM Vorschlag
-- (nur an die Person, die ihn gerade eingereicht / entschieden hat) und markiert sie als gemailt.
create or replace function public.notifications_take_emails(p_request uuid)
returns table (email text, full_name text, kind text, title text, comment text)
language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not exists (
    select 1 from public.page_change_requests r
     where r.id = p_request and (r.created_by = auth.uid() or r.reviewed_by = auth.uid())
  ) then
    return;
  end if;
  return query
    with taken as (
      update public.notifications n set emailed_at = now()
       where n.request_id = p_request and n.emailed_at is null
      returning n.user_id, n.kind, n.title
    )
    select pr.email::text, pr.full_name::text, t.kind, t.title,
           (select r.review_comment from public.page_change_requests r where r.id = p_request)::text
      from taken t join public.profiles pr on pr.id = t.user_id
     where pr.is_active;
end;
$$;
revoke execute on function public.notifications_take_emails(uuid) from public, anon;
grant  execute on function public.notifications_take_emails(uuid) to authenticated;
