-- =====================================================================
-- intern-wich-immobilien – Platzhalter-Konten für echte Mitarbeitende
--
--  * Entscheidung Caleb (20.11.2026): Die echten Kolleg:innen bekommen schon jetzt ein Konto
--    (Name + E-Mail aus onOffice, verknüpft mit ihrem onOffice-Benutzer) – „Platzhalter“:
--      - Anmelden noch gesperrt, bis ein Admin „Zugang freischalten“ klickt (dann „Passwort vergessen“).
--      - Admins können sie mit „Ansicht als …“ nur ANSEHEN – nie in ihrem Namen handeln (auch nicht im Testmodus).
--      - Man kann ihnen schon Aufgaben geben; 🔔 Benachrichtigungen warten auf sie, E-Mails gehen erst nach Freischaltung raus.
--  * Angelegt werden sie mit `npm run team:anlegen`, die Testkonten entfernt `npm run testkonten:loeschen`.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0026.
-- =====================================================================

alter table public.profiles add column if not exists is_placeholder boolean not null default false;

-- Nie im Namen eines Platzhalter-Kontos handeln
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
  if exists (select 1 from public.profiles where id = p_as and is_placeholder) then
    raise exception 'act as not allowed'; -- Platzhalter: nur ansehen
  end if;
  if not exists (select 1 from public.profiles where id = p_as and is_active) then
    raise exception 'unknown person';
  end if;
  return p_as;
end;
$$;

-- Keine E-Mails an Platzhalter-Konten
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
       where n.ticket_id = p_ticket and n.kind in ('ticket_new', 'task_new') and n.emailed_at is null
      returning n.user_id, n.kind, n.title
    )
    select pr.email::text, pr.full_name::text, t.kind, t.title
      from taken t join public.profiles pr on pr.id = t.user_id
     where pr.is_active and not pr.is_placeholder;  -- noch nicht freigeschaltet: keine E-Mails
end;
$$;

-- Zugang freischalten: Anmeldung entsperren, Platzhalter-Markierung weg. Danach setzt die Person ihr Passwort
-- über „Passwort vergessen“ und richtet den Authenticator ein.
create or replace function public.admin_unlock_placeholder(p_user uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  if not exists (select 1 from public.profiles where id = p_user and is_placeholder) then
    raise exception 'not a placeholder';
  end if;
  update public.profiles set is_placeholder = false, is_active = true where id = p_user;
  update auth.users set banned_until = null where id = p_user;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (auth.uid(), 'placeholder_unlock', 'profiles', p_user::text, jsonb_build_object('user', p_user));
end;
$$;

-- Personenliste fürs Admin-Dashboard: + Platzhalter
drop function if exists public.admin_users();
create function public.admin_users()
returns table (
  id uuid, email text, full_name text, is_active boolean, roles text[], created_at timestamptz,
  last_sign_in_at timestamptz, has_mfa boolean, changes_30d int, last_change_at timestamptz,
  onoffice_user_id text, is_test boolean, is_placeholder boolean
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
           p.onoffice_user_id, p.is_test, p.is_placeholder
      from public.profiles p
      left join auth.users u on u.id = p.id
     order by p.is_active desc, p.is_test, coalesce(p.full_name, p.email);
end;
$$;

-- Team-Seite: + „noch nicht angemeldet“
drop function if exists public.team_directory();
create function public.team_directory()
returns table (id uuid, name text, email text, roles text[], onoffice_user text, is_test boolean, is_placeholder boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed';
  end if;
  return query
    select p.id,
           coalesce(p.full_name, p.email)::text,
           p.email::text,
           coalesce((select array_agg(r.role order by r.role) from public.user_roles r
                      where r.user_id = p.id and r.role <> 'everyone'), '{}'),
           (select coalesce(o.name, o.username) from public.onoffice_users o where o.id = p.onoffice_user_id),
           p.is_test,
           p.is_placeholder
      from public.profiles p
     where p.is_active and (not p.is_test or public.is_admin())
     order by p.is_test, coalesce(p.full_name, p.email);
end;
$$;

-- „Ansicht als …“: + ob die Person ein Platzhalter ist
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
           'is_placeholder', p.is_placeholder,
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

do $$
declare f text;
begin
  foreach f in array array['it_actor(uuid)', 'notifications_take_ticket_emails(uuid)', 'admin_unlock_placeholder(uuid)',
                           'admin_users()', 'team_directory()', 'admin_view_as(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
