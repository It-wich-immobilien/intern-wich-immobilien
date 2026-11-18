-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 Update 5: Zugriff & Vertraulich
--
--  * Zugriff per Seite einstellen (Rollen, einzelne Personen, Bereichs-Bearbeiter),
--    optional für alle Unterseiten übernehmen.
--  * VERTRAULICHE BEREICHE: eine Seite (und alles darunter) ist nur für namentlich
--    eingetragene Personen sichtbar – AUCH NICHT für Admins.
--    Nur Mitglieder können den Bereich ändern, Mitglieder verwalten oder die
--    Vertraulichkeit aufheben. Admins können einen Bereich vertraulich STELLEN,
--    danach aber nicht mehr hineinsehen (außer sie tragen sich selbst ein).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0007.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Vertraulich-Markierung
-- ---------------------------------------------------------------------
alter table public.pages add column if not exists confidential boolean not null default false;


-- ---------------------------------------------------------------------
-- 2. Hilfsfunktionen
-- ---------------------------------------------------------------------
-- Nächste vertrauliche Seite über (oder gleich) dieser Seite – null = nicht vertraulich
create or replace function public.page_vault_root(p_page uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  with recursive chain as (
    select p.id, p.parent_id, p.confidential, 0 as depth from public.pages p where p.id = p_page
    union all
    select p.id, p.parent_id, p.confidential, c.depth + 1
      from public.pages p join chain c on p.id = c.parent_id
     where c.depth < 50
  )
  select id from chain where confidential order by depth limit 1;
$$;

-- Ist die angemeldete Person namentlich im vertraulichen Bereich eingetragen?
create or replace function public.is_vault_member(p_page uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select exists (
      select 1 from public.page_access pa
       where pa.page_id = r.root and pa.user_id = auth.uid()
    )
    from (select public.page_vault_root(p_page) as root) r
    where r.root is not null
  ), false);
$$;

-- Wer darf die Seite sehen?
--   vertraulich: NUR eingetragene Personen (kein Admin-Vorrang)
--   sonst:       Admins, passende Rolle oder einzelne Person
create or replace function public.can_view_page(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when public.page_vault_root(p_page_id) is not null then public.is_vault_member(p_page_id)
    else public.is_admin() or exists (
      select 1 from public.page_access pa
       where pa.page_id = p_page_id
         and (pa.user_id = auth.uid() or (pa.role is not null and public.has_role(pa.role)))
    )
  end;
$$;

-- Wer darf bearbeiten (direkt oder per Vorschlag)?
create or replace function public.can_edit_page(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  with recursive chain as (
    select p.id, p.parent_id from public.pages p where p.id = p_page_id
    union all
    select p.id, p.parent_id from public.pages p join chain c on p.id = c.parent_id
  )
  select public.can_view_page(p_page_id) and (
       public.is_admin()
    or public.is_vault_member(p_page_id)
    or exists (select 1 from public.pages p where p.id = p_page_id and p.created_by = auth.uid())
    or exists (select 1 from public.page_editors e join chain c on c.id = e.page_id where public.has_role(e.role))
  );
$$;

-- Wer ändert DIREKT (ohne Freigabe)? Admins außerhalb vertraulicher Bereiche, Mitglieder darin.
create or replace function public.can_direct_edit(p_page uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when public.page_vault_root(p_page) is not null then public.is_vault_member(p_page)
    else public.is_admin()
  end;
$$;

-- Wer darf den Zugriff einstellen? Gleiche Regel, plus Authenticator-Code.
create or replace function public.can_manage_access(p_page uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.jwt() ->> 'aal') = 'aal2' and public.can_direct_edit(p_page);
$$;

-- Alles, was die Oberfläche für eine Seite wissen muss – in einem Aufruf
create or replace function public.wiki_page_rights(p_page uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_root uuid := public.page_vault_root(p_page);
  v_view boolean := exists (select 1 from public.pages where id = p_page) and public.can_view_page(p_page);
begin
  return jsonb_build_object(
    'is_admin',      public.is_admin(),
    'can_view',      v_view,
    'can_edit',      v_view and public.can_edit_page(p_page),
    'direct',        v_view and public.can_direct_edit(p_page),
    'manage_access', v_view and public.can_manage_access(p_page),
    'vault_root',    case when v_view then v_root end,
    'is_vault_root', v_view and v_root = p_page
  );
end;
$$;

revoke execute on function public.page_vault_root(uuid)   from public, anon;
revoke execute on function public.is_vault_member(uuid)   from public, anon;
revoke execute on function public.can_direct_edit(uuid)   from public, anon;
revoke execute on function public.can_manage_access(uuid) from public, anon;
revoke execute on function public.wiki_page_rights(uuid)  from public, anon;
grant  execute on function public.page_vault_root(uuid)   to authenticated;
grant  execute on function public.is_vault_member(uuid)   to authenticated;
grant  execute on function public.can_direct_edit(uuid)   to authenticated;
grant  execute on function public.can_manage_access(uuid) to authenticated;
grant  execute on function public.wiki_page_rights(uuid)  to authenticated;


-- ---------------------------------------------------------------------
-- 3. Schutz: Vertraulichkeit nur über die Funktionen unten ändern,
--    Seiten nicht in/aus vertraulichen Bereichen verschieben
-- ---------------------------------------------------------------------
create or replace function public.pages_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if coalesce(current_setting('wiki.allow_confidential', true), '') <> 'on' then
    if tg_op = 'INSERT' and new.confidential then
      raise exception 'Vertraulichkeit nur über die Zugriffs-Einstellungen' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.confidential is distinct from old.confidential then
      raise exception 'Vertraulichkeit nur über die Zugriffs-Einstellungen' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id
     and public.page_vault_root(new.parent_id) is distinct from public.page_vault_root(old.parent_id) then
    raise exception 'Seiten können nicht in oder aus vertraulichen Bereichen verschoben werden' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists pages_guard on public.pages;
create trigger pages_guard before insert or update on public.pages
  for each row execute function public.pages_guard();


-- ---------------------------------------------------------------------
-- 4. Änderungsprotokoll (audit_log): bei vertraulichen Seiten KEIN Titel, KEIN Pfad
-- ---------------------------------------------------------------------
create or replace function public.pages_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'content_md' - 'content_json' - 'search' end;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'content_md' - 'content_json' - 'search' end;
  v_secret boolean;
begin
  v_secret := coalesce((n ->> 'confidential')::boolean, false)
           or coalesce((o ->> 'confidential')::boolean, false)
           or public.page_vault_root(coalesce((n ->> 'parent_id')::uuid, (o ->> 'parent_id')::uuid)) is not null;
  if v_secret then
    n := case when n is not null then jsonb_build_object('id', n -> 'id', 'confidential', true, 'updated_by', n -> 'updated_by') end;
    o := case when o is not null then jsonb_build_object('id', o -> 'id', 'confidential', true) end;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), 'pages', coalesce(n ->> 'id', o ->> 'id'), o, n);
  return null;
end;
$$;


-- ---------------------------------------------------------------------
-- 5. Row-level security neu (Admin-Vorrang gilt nicht mehr in vertraulichen Bereichen)
-- ---------------------------------------------------------------------
drop policy if exists pages_read   on public.pages;
drop policy if exists pages_admin  on public.pages;
drop policy if exists pages_insert on public.pages;
drop policy if exists pages_update on public.pages;
drop policy if exists pages_delete on public.pages;

create policy pages_read on public.pages for select to authenticated
  using (public.can_view_page(id) and (status = 'published' or public.can_direct_edit(id)));
create policy pages_insert on public.pages for insert to authenticated
  with check ((select public.is_admin()) and not confidential
              and (parent_id is null or public.page_vault_root(parent_id) is null));
create policy pages_update on public.pages for update to authenticated
  using (public.can_direct_edit(id)) with check (public.can_direct_edit(id));
create policy pages_delete on public.pages for delete to authenticated
  using ((select public.is_admin()) and public.page_vault_root(id) is null);

drop policy if exists page_versions_read on public.page_versions;
create policy page_versions_read on public.page_versions for select to authenticated
  using (
    public.can_view_page(page_id)
    and (public.can_direct_edit(page_id)
         or exists (select 1 from public.pages p where p.id = page_id and p.status = 'published'))
  );

-- Zugriffslisten: lesen wer die Seite sieht; ändern nur Admins außerhalb vertraulicher Bereiche
-- (in vertraulichen Bereichen nur über wiki_set_access / wiki_set_confidential)
drop policy if exists page_access_admin on public.page_access;
create policy page_access_admin on public.page_access for all to authenticated
  using ((select public.is_admin()) and public.page_vault_root(page_id) is null)
  with check ((select public.is_admin()) and public.page_vault_root(page_id) is null);

drop policy if exists page_editors_admin on public.page_editors;
create policy page_editors_admin on public.page_editors for all to authenticated
  using ((select public.is_admin()) and public.page_vault_root(page_id) is null)
  with check ((select public.is_admin()) and public.page_vault_root(page_id) is null);

-- Vorschläge: in vertraulichen Bereichen gibt es keine (Mitglieder ändern direkt)
drop policy if exists change_requests_read   on public.page_change_requests;
drop policy if exists change_requests_insert on public.page_change_requests;
drop policy if exists change_requests_admin  on public.page_change_requests;

create policy change_requests_read on public.page_change_requests for select to authenticated
  using (
    created_by = (select auth.uid())
    or ((select public.is_admin()) and public.page_vault_root(coalesce(page_id, parent_id)) is null)
  );

create policy change_requests_insert on public.page_change_requests for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and status = 'pending' and source = 'user'
    and reviewed_by is null and reviewed_at is null and result_page_id is null
    and public.page_vault_root(coalesce(page_id, parent_id)) is null
    and (
      (kind = 'edit' and public.can_edit_page(page_id))
      or (kind = 'new' and public.can_view_page(parent_id))
    )
  );

create policy change_requests_admin on public.page_change_requests for all to authenticated
  using ((select public.is_admin()) and public.page_vault_root(coalesce(page_id, parent_id)) is null)
  with check ((select public.is_admin()) and public.page_vault_root(coalesce(page_id, parent_id)) is null);


-- ---------------------------------------------------------------------
-- 6. Bestehende Funktionen anpassen
-- ---------------------------------------------------------------------
-- Seite direkt anlegen: Admins (außerhalb) und Mitglieder (innerhalb vertraulicher Bereiche)
create or replace function public.wiki_admin_create_page(
  p_parent uuid, p_slug text, p_title text, p_md text, p_json jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not public.can_direct_edit(p_parent) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return public.wiki_insert_page(p_parent, p_slug, p_title, p_md, p_json, auth.uid());
end;
$$;

-- Freigeben: nie in vertraulichen Bereichen
create or replace function public.wiki_review_change(p_id uuid, p_approve boolean, p_comment text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r public.page_change_requests;
  v_page uuid;
begin
  perform public.require_admin_aal2();

  select * into r from public.page_change_requests where id = p_id for update;
  if r.id is null or r.status <> 'pending' then
    raise exception 'request is not pending';
  end if;
  if public.page_vault_root(coalesce(r.page_id, r.parent_id)) is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_approve then
    perform set_config('wiki.author', coalesce(r.created_by::text, ''), true);
    perform set_config('wiki.note', case when r.source = 'doc-sync' then 'Doku-Update (freigegeben)' else 'Vorschlag freigegeben' end, true);
    perform set_config('wiki.docsync', case when r.source = 'doc-sync' then 'on' else '' end, true);

    if r.kind = 'new' then
      v_page := public.wiki_insert_page(r.parent_id, r.slug, r.title, r.content_md, r.content_json, r.created_by);
    else
      update public.pages
         set title = r.title, content_md = r.content_md, content_json = r.content_json
       where id = r.page_id;
      v_page := r.page_id;
    end if;
    perform public.wiki_reset_settings();
  end if;

  update public.page_change_requests
     set status         = (case when p_approve then 'approved' else 'rejected' end)::public.change_status,
         reviewed_by    = auth.uid(),
         reviewed_at    = now(),
         review_comment = nullif(trim(coalesce(p_comment, '')), ''),
         result_page_id = v_page
   where id = p_id;

  return v_page;
end;
$$;

-- Wiederherstellen: wer direkt ändern darf (Admin außerhalb, Mitglied innerhalb)
create or replace function public.wiki_restore_version(p_page uuid, p_version int, p_note text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.page_versions;
  v_path text;
begin
  if not public.can_manage_access(p_page) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v from public.page_versions where page_id = p_page and version = p_version;
  if v.id is null then
    raise exception 'version not found';
  end if;

  perform set_config('wiki.note', coalesce(nullif(p_note, ''), 'Wiederhergestellt: Version ' || p_version), true);
  update public.pages
     set title = v.title, content_md = v.content_md, content_json = v.content_json
   where id = p_page
  returning path into v_path;
  perform public.wiki_reset_settings();
  return v_path;
end;
$$;

-- Doku-Update: rührt vertrauliche Bereiche nie an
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
    if p_parent_path is not null then
      select id into v_parent from public.pages where path = p_parent_path;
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
    values (v_parent, p_path, p_title, p_md, 'published',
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
-- 7. NEU: Zugriff einer Seite einstellen
--    p_view_roles  Rollen, die sehen dürfen      p_view_users  einzelne Personen
--    p_editor_roles Rollen, die den Bereich bearbeiten dürfen
--    p_children    auch für alle Unterseiten (vertrauliche Unterbereiche bleiben unberührt)
--    Im vertraulichen Bereich: nur auf der obersten vertraulichen Seite, nur Personen.
-- ---------------------------------------------------------------------
create or replace function public.wiki_set_access(
  p_page uuid, p_view_roles text[], p_view_users uuid[], p_editor_roles text[], p_children boolean default false
)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_root uuid;
  v_targets uuid[];
  v_roles text[] := coalesce(p_view_roles, '{}');
  v_users uuid[] := coalesce(p_view_users, '{}');
  v_editors text[] := coalesce(p_editor_roles, '{}');
begin
  if not public.can_manage_access(p_page) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(v_roles || v_editors) r where not exists (select 1 from public.roles where key = r)) then
    raise exception 'unknown role';
  end if;
  if exists (select 1 from unnest(v_users) u where not exists (select 1 from public.profiles where id = u)) then
    raise exception 'unknown person';
  end if;

  v_root := public.page_vault_root(p_page);

  if v_root is not null then
    if v_root <> p_page then
      raise exception 'Zugriff wird auf der obersten vertraulichen Seite eingestellt';
    end if;
    if cardinality(v_users) = 0 then
      raise exception 'Ein vertraulicher Bereich braucht mindestens eine Person';
    end if;
    delete from public.page_access where page_id = p_page;
    insert into public.page_access (page_id, user_id, granted_by)
    select p_page, u, auth.uid() from (select distinct unnest(v_users) u) x;
    return 1;
  end if;

  -- Ziel-Seiten: die Seite selbst, optional alle Unterseiten (ohne vertrauliche Unterbereiche)
  with recursive tree as (
    select p.id from public.pages p where p.id = p_page
    union all
    select c.id from public.pages c join tree t on c.parent_id = t.id
     where p_children and not c.confidential
  )
  select array_agg(id) into v_targets from tree;

  delete from public.page_access where page_id = any (v_targets);
  insert into public.page_access (page_id, role, granted_by)
  select t, r, auth.uid() from unnest(v_targets) t, (select distinct unnest(v_roles) r) x
   where r <> 'admin';
  insert into public.page_access (page_id, user_id, granted_by)
  select t, u, auth.uid() from unnest(v_targets) t, (select distinct unnest(v_users) u) x;

  -- Bereichs-Bearbeiter gelten für die Seite und alles darunter → nur auf der Seite selbst setzen,
  -- bei "auch Unterseiten" eigene Einträge der Unterseiten entfernen
  delete from public.page_editors where page_id = any (v_targets);
  insert into public.page_editors (page_id, role, granted_by)
  select p_page, r, auth.uid() from (select distinct unnest(v_editors) r) x where r not in ('admin', 'everyone');

  return cardinality(v_targets);
end;
$$;


-- ---------------------------------------------------------------------
-- 8. NEU: Vertraulich stellen / aufheben
--    Stellen: Admin (Authenticator-Code), Seite noch nicht vertraulich, mindestens eine Person.
--    Aufheben: nur ein eingetragenes Mitglied. Danach sehen Admins die Seite wieder.
-- ---------------------------------------------------------------------
create or replace function public.wiki_set_confidential(p_page uuid, p_on boolean, p_members uuid[] default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_members uuid[] := coalesce(p_members, '{}');
  v_root uuid := public.page_vault_root(p_page);
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_on then
    if v_root is not null then
      raise exception 'Seite liegt bereits in einem vertraulichen Bereich';
    end if;
    if not public.is_admin() then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if cardinality(v_members) = 0 then
      raise exception 'Ein vertraulicher Bereich braucht mindestens eine Person';
    end if;
    if exists (select 1 from unnest(v_members) u where not exists (select 1 from public.profiles where id = u)) then
      raise exception 'unknown person';
    end if;

    -- Offene Vorschläge im Bereich zurückziehen (Admins würden sie sonst sehen)
    with recursive tree as (
      select id from public.pages where id = p_page
      union all
      select c.id from public.pages c join tree t on c.parent_id = t.id
    )
    update public.page_change_requests
       set status = 'withdrawn', review_comment = 'Bereich wurde vertraulich gestellt'
     where status = 'pending' and coalesce(page_id, parent_id) in (select id from tree);

    perform set_config('wiki.allow_confidential', 'on', true);
    update public.pages set confidential = true where id = p_page;
    perform set_config('wiki.allow_confidential', '', true);

    delete from public.page_access where page_id = p_page;
    insert into public.page_access (page_id, user_id, granted_by)
    select p_page, u, auth.uid() from (select distinct unnest(v_members) u) x;
    return true;
  end if;

  -- Aufheben
  if v_root is distinct from p_page or not public.is_vault_member(p_page) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform set_config('wiki.allow_confidential', 'on', true);
  update public.pages set confidential = false where id = p_page;
  perform set_config('wiki.allow_confidential', '', true);
  return false;
end;
$$;

revoke execute on function public.wiki_set_access(uuid, text[], uuid[], text[], boolean) from public, anon;
grant  execute on function public.wiki_set_access(uuid, text[], uuid[], text[], boolean) to authenticated;
revoke execute on function public.wiki_set_confidential(uuid, boolean, uuid[]) from public, anon;
grant  execute on function public.wiki_set_confidential(uuid, boolean, uuid[]) to authenticated;
