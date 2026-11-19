-- =====================================================================
-- intern-wich-immobilien – WICH-1 Login und Rollen (Update 1)
-- Email allowlist, profiles, roles, audit log, enforced authenticator (MFA)
--
-- How to run: Supabase Dashboard → SQL Editor → paste everything → Run.
-- Then: Authentication → Hooks → "Before User Created" → Postgres
--       → schema public → function hook_before_user_created → Save.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Roles
-- ---------------------------------------------------------------------
create table public.roles (
  key         text primary key,
  label       text not null,
  description text
);

insert into public.roles (key, label, description) values
  ('admin',      'Admin',            'Verwaltet Benutzer, Rollen und Freigaben'),
  ('management', 'Geschäftsführung', 'Finanzen und interne Strategie'),
  ('sales',      'Vertrieb',         'Makler und Akquise'),
  ('office',     'Office',           'Backoffice und Fulfillment'),
  ('everyone',   'Alle',             'Allgemeines Firmenwissen');


-- ---------------------------------------------------------------------
-- 2. Email allowlist: only these addresses can create an account.
--    roles = the roles the person gets automatically when signing up.
-- ---------------------------------------------------------------------
create table public.allowed_emails (
  email     text primary key check (email = lower(email)),
  full_name text,
  roles     text[] not null default '{everyone}',
  note      text,
  added_by  uuid references auth.users (id) on delete set null,
  added_at  timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 3. Profiles and role assignments
-- ---------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text,
  is_active  boolean not null default true,   -- set to false when someone leaves
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       text not null references public.roles (key),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);


-- ---------------------------------------------------------------------
-- 4. Audit log: who did what, when. Nobody can edit or delete entries.
-- ---------------------------------------------------------------------
create table public.audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor     uuid,                 -- auth user id, null = system / SQL editor
  action    text not null,        -- insert / update / delete / or app events like 'login'
  entity    text not null,        -- table or object type
  entity_id text,
  old_data  jsonb,
  new_data  jsonb,
  details   jsonb
);

create index audit_log_at_idx     on public.audit_log (at desc);
create index audit_log_actor_idx  on public.audit_log (actor);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);


-- ---------------------------------------------------------------------
-- 5. Helper functions for access rules
-- ---------------------------------------------------------------------
create or replace function public.has_role(r text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid()
      and ur.role = r
      and p.is_active
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.has_role('admin');
$$;


-- ---------------------------------------------------------------------
-- 6. Auth hook: reject sign-ups from emails not on the allowlist
-- ---------------------------------------------------------------------
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(event -> 'user' ->> 'email');
begin
  if v_email is null
     or not exists (select 1 from public.allowed_emails where email = v_email) then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Diese E-Mail-Adresse ist nicht freigeschaltet. Bitte wende dich an einen Admin.'
      )
    );
  end if;
  return '{}'::jsonb;
end;
$$;

grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;


-- ---------------------------------------------------------------------
-- 7. On new account: create profile + assign roles from the allowlist
--    ('everyone' is always added)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  a public.allowed_emails;
begin
  select * into a from public.allowed_emails where email = lower(new.email);

  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), a.full_name);

  insert into public.user_roles (user_id, role)
  select new.id, r.key
  from public.roles r
  where r.key = 'everyone' or r.key = any (coalesce(a.roles, '{}'))
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------
-- 8. Automatic audit trail on the foundation tables
-- ---------------------------------------------------------------------
create or replace function public.audit_trigger()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  r jsonb := coalesce(n, o);
begin
  insert into public.audit_log (actor, action, entity, entity_id, old_data, new_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(r ->> 'id', r ->> 'key', r ->> 'email', r ->> 'user_id'),
    o,
    n
  );
  return null;
end;
$$;

create trigger audit_roles          after insert or update or delete on public.roles          for each row execute function public.audit_trigger();
create trigger audit_allowed_emails after insert or update or delete on public.allowed_emails for each row execute function public.audit_trigger();
create trigger audit_profiles       after insert or update or delete on public.profiles       for each row execute function public.audit_trigger();
create trigger audit_user_roles     after insert or update or delete on public.user_roles     for each row execute function public.audit_trigger();

-- App-level events (login, AI chat request, export …) logged from the app
create or replace function public.log_event(
  p_action text, p_entity text, p_entity_id text default null, p_details jsonb default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (auth.uid(), left(p_action, 100), left(p_entity, 100), left(p_entity_id, 200), p_details);
end;
$$;

revoke execute on function public.log_event(text, text, text, jsonb) from anon, public;
grant  execute on function public.log_event(text, text, text, jsonb) to authenticated;


-- ---------------------------------------------------------------------
-- 9. Row-level security
--    Every table: (a) authenticator step (aal2) required, (b) role rules.
-- ---------------------------------------------------------------------
alter table public.roles          enable row level security;
alter table public.allowed_emails enable row level security;
alter table public.profiles       enable row level security;
alter table public.user_roles     enable row level security;
alter table public.audit_log      enable row level security;

revoke all on public.roles, public.allowed_emails, public.profiles,
              public.user_roles, public.audit_log from anon;

-- (a) No access at all without the authenticator code
create policy mfa_required on public.roles          as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.allowed_emails as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.profiles       as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.user_roles     as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_required on public.audit_log      as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2') with check ((select auth.jwt() ->> 'aal') = 'aal2');

-- (b) Role rules
-- roles: everyone can read the list, only admins change it
create policy roles_read  on public.roles for select to authenticated using (true);
create policy roles_admin on public.roles for all    to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- allowlist: admins only
create policy allowed_emails_admin on public.allowed_emails for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- profiles: colleagues can see each other, only admins change them
create policy profiles_read  on public.profiles for select to authenticated using (true);
create policy profiles_admin on public.profiles for all    to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- user_roles: you see your own roles, admins see and change all
create policy user_roles_read_own on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_roles_admin    on public.user_roles for all    to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- audit_log: admins can read; nobody can write or delete directly
create policy audit_log_admin_read on public.audit_log for select to authenticated
  using ((select public.is_admin()));


-- ---------------------------------------------------------------------
-- 10. First admins – REPLACE the placeholder emails before running
-- ---------------------------------------------------------------------
insert into public.allowed_emails (email, full_name, roles, note) values
  ('james@wich-immobilien.de',  'Caleb James',       '{admin,management}', 'Bootstrap admin'),
  ('wich@wich-immobilien.de', 'Niclas Wich', '{admin,management}', 'Bootstrap admin');
