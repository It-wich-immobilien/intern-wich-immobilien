-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 Dokumentationsseiten (Update 2)
-- Editing with approval:
--   * Admins edit and create pages directly (live immediately).
--   * Everyone else submits a CHANGE REQUEST (new page or edit) that an admin
--     approves or rejects. The published version stays visible until then.
--   * Edit rights: admin, the page's creator, or a role listed as editor of the
--     page or of any page above it (section).
--   * New pages may be suggested under any page the person can read.
--
-- How to run: Supabase (wich-dev) → SQL Editor → paste everything → Run.
-- Requires 0001 + 0002.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Helper: admin actions require the authenticator code (aal2)
-- ---------------------------------------------------------------------
create or replace function public.require_admin_aal2()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;


-- ---------------------------------------------------------------------
-- 2. Section editors: which roles may edit a page and everything below it
-- ---------------------------------------------------------------------
create table public.page_editors (
  page_id    uuid not null references public.pages (id) on delete cascade,
  role       text not null references public.roles (key) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (page_id, role)
);

create trigger audit_page_editors after insert or update or delete on public.page_editors
  for each row execute function public.audit_trigger();


-- ---------------------------------------------------------------------
-- 3. May the current user edit this page?
-- ---------------------------------------------------------------------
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
    or exists (select 1 from public.pages p where p.id = p_page_id and p.created_by = auth.uid())
    or exists (select 1 from public.page_editors e join chain c on c.id = e.page_id where public.has_role(e.role))
  );
$$;


-- ---------------------------------------------------------------------
-- 4. Change requests (suggestions waiting for approval)
-- ---------------------------------------------------------------------
create type public.change_status as enum ('pending', 'approved', 'rejected', 'withdrawn');

create table public.page_change_requests (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('new', 'edit')),
  page_id         uuid references public.pages (id) on delete cascade,  -- edit: the page
  parent_id       uuid references public.pages (id) on delete cascade,  -- new: where to add it
  slug            text check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),       -- new: last part of the address
  title           text not null check (length(title) between 1 and 200),
  content_md      text not null default '',
  content_json    jsonb,
  base_updated_at timestamptz,          -- edit: page version the change is based on
  status          public.change_status not null default 'pending',
  created_by      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  reviewed_by     uuid references public.profiles (id) on delete set null,
  reviewed_at     timestamptz,
  review_comment  text,
  result_page_id  uuid references public.pages (id) on delete set null,
  check (
    (kind = 'edit' and page_id is not null and parent_id is null)
    or (kind = 'new' and parent_id is not null and page_id is null and slug is not null)
  )
);

create index page_change_requests_status_idx on public.page_change_requests (status, created_at);
create index page_change_requests_user_idx on public.page_change_requests (created_by, created_at desc);

create or replace function public.change_requests_touch()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger change_requests_touch before update on public.page_change_requests
  for each row execute function public.change_requests_touch();

-- Audit without copying the full text
create or replace function public.change_requests_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'content_md' - 'content_json' end;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'content_md' - 'content_json' end;
begin
  insert into public.audit_log (actor, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), 'page_change_requests', coalesce(n ->> 'id', o ->> 'id'), o, n);
  return null;
end;
$$;

create trigger change_requests_audit after insert or update or delete on public.page_change_requests
  for each row execute function public.change_requests_audit();


-- ---------------------------------------------------------------------
-- 5. Internal: insert a new published page under a parent
--    (unique address, appended at the end, same visibility as the parent)
-- ---------------------------------------------------------------------
create or replace function public.wiki_insert_page(
  p_parent uuid, p_slug text, p_title text, p_md text, p_json jsonb, p_creator uuid
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_parent_path text;
  v_base text;
  v_path text;
  v_n int := 1;
  v_pos int;
  v_id uuid;
begin
  select path into v_parent_path from public.pages where id = p_parent;
  if v_parent_path is null then
    raise exception 'parent page not found';
  end if;

  v_base := v_parent_path || '/' || p_slug;
  v_path := v_base;
  while exists (select 1 from public.pages where path = v_path) loop
    v_n := v_n + 1;
    v_path := v_base || '-' || v_n;
  end loop;

  select coalesce(max(position), -1) + 1 into v_pos from public.pages where parent_id = p_parent;

  insert into public.pages (parent_id, path, title, content_md, content_json, status, position, created_by, updated_by)
  values (p_parent, v_path, p_title, p_md, p_json, 'published', v_pos, p_creator, p_creator)
  returning id into v_id;

  insert into public.page_access (page_id, role, user_id)
  select v_id, pa.role, pa.user_id from public.page_access pa where pa.page_id = p_parent;

  return v_id;
end;
$$;

revoke execute on function public.wiki_insert_page(uuid, text, text, text, jsonb, uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 6. Admin: create a page directly (live immediately)
-- ---------------------------------------------------------------------
create or replace function public.wiki_admin_create_page(
  p_parent uuid, p_slug text, p_title text, p_md text, p_json jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return public.wiki_insert_page(p_parent, p_slug, p_title, p_md, p_json, auth.uid());
end;
$$;

revoke execute on function public.wiki_admin_create_page(uuid, text, text, text, jsonb) from public, anon;
grant  execute on function public.wiki_admin_create_page(uuid, text, text, text, jsonb) to authenticated;


-- ---------------------------------------------------------------------
-- 7. Admin: approve or reject a change request
-- ---------------------------------------------------------------------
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
    if r.kind = 'new' then
      v_page := public.wiki_insert_page(r.parent_id, r.slug, r.title, r.content_md, r.content_json, r.created_by);
    else
      update public.pages
         set title = r.title, content_md = r.content_md, content_json = r.content_json
       where id = r.page_id;
      v_page := r.page_id;
    end if;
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

revoke execute on function public.wiki_review_change(uuid, boolean, text) from public, anon;
grant  execute on function public.wiki_review_change(uuid, boolean, text) to authenticated;


-- ---------------------------------------------------------------------
-- 8. Row-level security
-- ---------------------------------------------------------------------
alter table public.page_editors         enable row level security;
alter table public.page_change_requests enable row level security;

revoke all on public.page_editors, public.page_change_requests from anon;

create policy mfa_required on public.page_editors as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.page_change_requests as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- Section editors: everyone may read (to know who maintains a section), admins change
create policy page_editors_read  on public.page_editors for select to authenticated using (true);
create policy page_editors_admin on public.page_editors for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Change requests: own requests + admins
create policy change_requests_read on public.page_change_requests for select to authenticated
  using (created_by = (select auth.uid()) or (select public.is_admin()));

create policy change_requests_insert on public.page_change_requests for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null and reviewed_at is null and result_page_id is null
    and (
      (kind = 'edit' and public.can_edit_page(page_id))
      or (kind = 'new' and public.can_view_page(parent_id))
    )
  );

-- Own pending requests can be changed or withdrawn (not approved by oneself)
create policy change_requests_update_own on public.page_change_requests for update to authenticated
  using (created_by = (select auth.uid()) and status = 'pending')
  with check (
    created_by = (select auth.uid())
    and status in ('pending', 'withdrawn')
    and reviewed_by is null and reviewed_at is null and result_page_id is null
    and (
      (kind = 'edit' and public.can_edit_page(page_id))
      or (kind = 'new' and public.can_view_page(parent_id))
    )
  );

create policy change_requests_admin on public.page_change_requests for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
