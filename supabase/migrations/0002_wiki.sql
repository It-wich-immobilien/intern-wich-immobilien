-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 Dokumentationsseiten (Update 1)
-- Wiki pages (tree), access per page, version history, full-text search
--
-- How to run: Supabase (wich-dev) → SQL Editor → paste everything → Run.
-- Requires 0001_foundation.sql.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Pages
-- ---------------------------------------------------------------------
create type public.page_status as enum ('draft', 'in_review', 'published', 'archived');

create table public.pages (
  id           uuid primary key default gen_random_uuid(),
  parent_id    uuid references public.pages (id) on delete restrict,  -- tree: null = top level
  path         text not null unique                                   -- address: /wiki/<path>
               check (path ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'),
  title        text not null check (length(title) between 1 and 200),
  content_md   text not null default '',   -- Markdown (used for display, search, AI chat)
  content_json jsonb,                      -- block-editor format (from Update 2 on)
  status       public.page_status not null default 'draft',
  position     integer not null default 0, -- order among siblings
  created_by   uuid references public.profiles (id) on delete set null,
  updated_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  search       tsvector generated always as (
                 setweight(to_tsvector('german', coalesce(title, '')), 'A') ||
                 setweight(to_tsvector('german', coalesce(content_md, '')), 'B')
               ) stored
);

create index pages_parent_idx on public.pages (parent_id, position);
create index pages_search_idx on public.pages using gin (search);


-- ---------------------------------------------------------------------
-- 2. Who may see a page: by role OR by individual person
-- ---------------------------------------------------------------------
create table public.page_access (
  id         bigint generated always as identity primary key,
  page_id    uuid not null references public.pages (id) on delete cascade,
  role       text references public.roles (key) on delete cascade,
  user_id    uuid references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  check ((role is null) <> (user_id is null))   -- exactly one of the two
);

create unique index page_access_role_uniq on public.page_access (page_id, role) where role is not null;
create unique index page_access_user_uniq on public.page_access (page_id, user_id) where user_id is not null;


-- ---------------------------------------------------------------------
-- 3. Version history: every change to title, content or status is kept
-- ---------------------------------------------------------------------
create table public.page_versions (
  id           bigint generated always as identity primary key,
  page_id      uuid not null references public.pages (id) on delete cascade,
  version      integer not null,
  title        text not null,
  content_md   text not null,
  content_json jsonb,
  status       public.page_status not null,
  created_by   uuid,
  created_at   timestamptz not null default now(),
  unique (page_id, version)
);


-- ---------------------------------------------------------------------
-- 4. Helper: may the current user see this page?
--    Admins see everything. Others need a matching role or a personal entry.
-- ---------------------------------------------------------------------
create or replace function public.can_view_page(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.page_access pa
    where pa.page_id = p_page_id
      and (pa.user_id = auth.uid() or (pa.role is not null and public.has_role(pa.role)))
  );
$$;


-- ---------------------------------------------------------------------
-- 5. Automatik: updated_at, versions, audit log
-- ---------------------------------------------------------------------
create or replace function public.pages_touch()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger pages_touch before update on public.pages
  for each row execute function public.pages_touch();

create or replace function public.pages_version()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or new.title is distinct from old.title
     or new.content_md is distinct from old.content_md
     or new.status is distinct from old.status then
    insert into public.page_versions (page_id, version, title, content_md, content_json, status, created_by)
    values (
      new.id,
      coalesce((select max(v.version) from public.page_versions v where v.page_id = new.id), 0) + 1,
      new.title, new.content_md, new.content_json, new.status, auth.uid()
    );
  end if;
  return null;
end;
$$;

create trigger pages_version after insert or update on public.pages
  for each row execute function public.pages_version();

-- Audit: who changed which page – without copying the whole text (that is in page_versions)
create or replace function public.pages_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'content_md' - 'content_json' - 'search' end;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'content_md' - 'content_json' - 'search' end;
begin
  insert into public.audit_log (actor, action, entity, entity_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), 'pages', coalesce(n ->> 'id', o ->> 'id'), o, n);
  return null;
end;
$$;

create trigger pages_audit after insert or update or delete on public.pages
  for each row execute function public.pages_audit();

create trigger audit_page_access after insert or update or delete on public.page_access
  for each row execute function public.audit_trigger();


-- ---------------------------------------------------------------------
-- 6. Row-level security
-- ---------------------------------------------------------------------
alter table public.pages         enable row level security;
alter table public.page_access   enable row level security;
alter table public.page_versions enable row level security;

revoke all on public.pages, public.page_access, public.page_versions from anon;

-- (a) Authenticator code required (same rule as all other tables)
create policy mfa_required on public.pages         as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.page_access   as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.page_versions as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- (b) Pages: published + allowed → visible. Admins see and change everything.
--     (Editing rights for other roles follow in Update 2/4 with the approval flow.)
create policy pages_read on public.pages for select to authenticated
  using ((select public.is_admin()) or (status = 'published' and public.can_view_page(id)));
create policy pages_admin on public.pages for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Access list: visible to people who may see the page; changed by admins
create policy page_access_read on public.page_access for select to authenticated
  using (public.can_view_page(page_id));
create policy page_access_admin on public.page_access for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Versions: admins; others only for published pages they may see. Written only by the trigger.
create policy page_versions_read on public.page_versions for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.pages p where p.id = page_id and p.status = 'published' and public.can_view_page(p.id))
  );
