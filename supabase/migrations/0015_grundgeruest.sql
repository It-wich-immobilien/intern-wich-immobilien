-- =====================================================================
-- intern-wich-immobilien – WICH-3.1 Grundgerüst
--
--  * Profile: Verknüpfung mit dem onOffice-Benutzer (für WICH-3.4) und Markierung „Testkonto“.
--  * Einstellungen (app_settings): u. a. „Ansicht als …“-Modus
--      full    = Admins können zum Testen als andere Person handeln (nur wich-dev!)
--      preview = nur ansehen, nichts im Namen anderer ausführen (vor dem Livegang)
--  * „Ansicht als …“ starten/beenden wird mit Namen protokolliert.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0014.
-- =====================================================================

alter table public.profiles
  add column if not exists onoffice_user_id text,
  add column if not exists is_test boolean not null default false;

-- Einstellungen
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
drop policy if exists app_settings_mfa on public.app_settings;
create policy app_settings_mfa on public.app_settings as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select to authenticated using (true);
-- Schreiben nur über admin_set_setting()

insert into public.app_settings (key, value) values ('act_as_mode', '"full"')
on conflict (key) do nothing;

drop trigger if exists app_settings_audit on public.app_settings;
create trigger app_settings_audit after insert or update or delete on public.app_settings
  for each row execute function public.audit_trigger();

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  if p_key = 'act_as_mode' and p_value::text not in ('"full"', '"preview"') then
    raise exception 'invalid value';
  end if;
  insert into public.app_settings (key, value, updated_by, updated_at)
  values (p_key, p_value, auth.uid(), now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- Darf ein Admin gerade im Namen anderer handeln? (wird ab WICH-3.2 von Aufgaben/Tickets benutzt)
create or replace function public.act_as_allowed()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.jwt() ->> 'aal') = 'aal2' and public.is_admin()
     and coalesce((select value #>> '{}' from public.app_settings where key = 'act_as_mode'), 'preview') = 'full';
$$;

-- onOffice-Benutzer + Testkonto setzen
create or replace function public.admin_set_person_meta(p_user uuid, p_onoffice text, p_is_test boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  update public.profiles
     set onoffice_user_id = nullif(trim(coalesce(p_onoffice, '')), ''),
         is_test = coalesce(p_is_test, false)
   where id = p_user;
end;
$$;

-- „Ansicht als …“: liefert Name + Rollen der Person und protokolliert den Start
create or replace function public.admin_view_as(p_user uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  perform public.require_admin_aal2();
  select jsonb_build_object(
           'id', p.id,
           'name', coalesce(p.full_name, p.email),
           'is_test', p.is_test,
           'roles', coalesce((select jsonb_agg(r.role order by r.role) from public.user_roles r where r.user_id = p.id), '[]'::jsonb)
         )
    into v
    from public.profiles p where p.id = p_user and p.is_active;
  if v is null then
    raise exception 'unknown person';
  end if;
  return v;
end;
$$;

create or replace function public.admin_view_as_log(p_user uuid, p_start boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (auth.uid(), case when p_start then 'view_as_start' else 'view_as_end' end, 'profiles', p_user::text,
          jsonb_build_object('user', p_user,
                             'mode', (select value #>> '{}' from public.app_settings where key = 'act_as_mode')));
end;
$$;

-- Personenliste fürs Dashboard: + onOffice-Benutzer, Testkonto
drop function if exists public.admin_users();
create function public.admin_users()
returns table (
  id uuid, email text, full_name text, is_active boolean, roles text[], created_at timestamptz,
  last_sign_in_at timestamptz, has_mfa boolean, changes_30d int, last_change_at timestamptz,
  onoffice_user_id text, is_test boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select p.id, p.email, p.full_name, p.is_active,
           coalesce((select array_agg(r.role order by r.role) from public.user_roles r where r.user_id = p.id and r.role <> 'everyone'), '{}'),
           p.created_at, u.last_sign_in_at,
           exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'),
           (select count(*)::int from public.audit_log a where a.actor = p.id and a.at > now() - interval '30 days'),
           (select max(a.at) from public.audit_log a where a.actor = p.id),
           p.onoffice_user_id, p.is_test
      from public.profiles p
      left join auth.users u on u.id = p.id
     order by p.is_active desc, p.is_test, coalesce(p.full_name, p.email);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['admin_set_setting(text, jsonb)', 'act_as_allowed()', 'admin_set_person_meta(uuid, text, boolean)',
                           'admin_view_as(uuid)', 'admin_view_as_log(uuid, boolean)', 'admin_users()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
