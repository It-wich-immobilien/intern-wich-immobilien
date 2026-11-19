-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 (Update 4): Verlauf, Rückgängig, Doku-Abgleich
-- * Versions record the real AUTHOR (also for approved suggestions), the approving
--   admin and a note (Erstellt / Vorschlag freigegeben / Wiederhergestellt / Doku-Update).
-- * wiki_restore_version(): admins restore/revert a version (with note).
-- * wiki_doc_sync(): documentation updates from development. Overwrites a page ONLY if
--   nobody changed it since the last documentation update – otherwise the update becomes
--   a flagged suggestion ("Konflikt") in Freigaben.
--
-- How to run: Supabase (wich-dev) → SQL Editor → paste everything → Run. Requires 0001–0006.
-- =====================================================================

-- 1. More details per version
alter table public.page_versions
  add column if not exists approved_by uuid references public.profiles (id) on delete set null,
  add column if not exists note text,
  add column if not exists is_doc_sync boolean not null default false;

-- Everything written so far without a person (import, documentation updates) counts as documentation update
update public.page_versions set is_doc_sync = true where created_by is null;

-- 2. Suggestions can also come from the documentation update (no person)
alter table public.page_change_requests alter column created_by drop not null;
alter table public.page_change_requests
  add column if not exists source text not null default 'user' check (source in ('user', 'doc-sync'));

-- 3. Who is the author of the current change? (set by the functions below, otherwise the logged-in user)
create or replace function public.wiki_author()
returns uuid
language sql stable set search_path = ''
as $$
  select coalesce(nullif(current_setting('wiki.author', true), '')::uuid, auth.uid());
$$;

create or replace function public.wiki_reset_settings()
returns void
language sql volatile set search_path = ''
as $$
  select set_config('wiki.author', '', true), set_config('wiki.note', '', true), set_config('wiki.docsync', '', true);
$$;

create or replace function public.pages_touch()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(public.wiki_author(), new.updated_by);
  return new;
end;
$$;

create or replace function public.pages_version()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_author_set boolean := nullif(current_setting('wiki.author', true), '') is not null;
begin
  if tg_op = 'INSERT'
     or new.title is distinct from old.title
     or new.content_md is distinct from old.content_md
     or new.status is distinct from old.status then
    insert into public.page_versions
      (page_id, version, title, content_md, content_json, status, created_by, approved_by, note, is_doc_sync)
    values (
      new.id,
      coalesce((select max(v.version) from public.page_versions v where v.page_id = new.id), 0) + 1,
      new.title, new.content_md, new.content_json, new.status,
      public.wiki_author(),
      case when v_author_set then auth.uid() end,
      coalesce(nullif(current_setting('wiki.note', true), ''), case when tg_op = 'INSERT' then 'Erstellt' end),
      coalesce(current_setting('wiki.docsync', true), '') = 'on'
    );
  end if;
  return null;
end;
$$;

-- 4. Approving keeps the suggester as author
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

-- 5. Admins: restore a version / undo a change
create or replace function public.wiki_restore_version(p_page uuid, p_version int, p_note text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.page_versions;
  v_path text;
begin
  perform public.require_admin_aal2();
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

revoke execute on function public.wiki_restore_version(uuid, int, text) from public, anon;
grant  execute on function public.wiki_restore_version(uuid, int, text) to authenticated;

-- 6. Documentation updates from development (run in the SQL Editor)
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
  -- SQL Editor (no logged-in person) or an admin with authenticator code
  if auth.uid() is not null then
    perform public.require_admin_aal2();
  end if;

  select * into v_page from public.pages where path = p_path;

  -- New page
  if v_page.id is null then
    if p_parent_path is not null then
      select id into v_parent from public.pages where path = p_parent_path;
      if v_parent is null then
        return 'FEHLER – übergeordnete Seite fehlt: ' || p_path;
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

  if v_page.title = p_title and v_page.content_md = p_md then
    return 'unverändert: ' || p_path;
  end if;

  -- Was the page changed by someone since the last documentation update?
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

  -- Conflict: never overwrite – becomes a flagged suggestion (replaces an older open one)
  update public.page_change_requests
     set status = 'withdrawn'
   where page_id = v_page.id and source = 'doc-sync' and status = 'pending';
  insert into public.page_change_requests (kind, page_id, title, content_md, base_updated_at, created_by, source)
  values ('edit', v_page.id, p_title, p_md, v_page.updated_at, null, 'doc-sync');
  return 'KONFLIKT – als Vorschlag in „Freigaben“: ' || p_path;
end;
$$;

revoke execute on function public.wiki_doc_sync(text, text, text, text, text[]) from public, anon;
grant  execute on function public.wiki_doc_sync(text, text, text, text, text[]) to authenticated;
