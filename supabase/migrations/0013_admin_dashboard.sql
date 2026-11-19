-- =====================================================================
-- intern-wich-immobilien – WICH-1.4 Update 1: Admin-Dashboard
--
--  1. Zugriff vergeben dürfen NUR Admins (Entscheidung 18.11.): Wer eine Seite sehen und bearbeiten
--     darf, darf deshalb noch keinen Zugriff vergeben – auch nicht Mitglieder eines 🔒 Bereichs.
--     In 🔒 Bereichen: nur Admins, die selbst eingetragen sind.
--  2. Funktionen für das Dashboard (nur Admins mit Authenticator-Code):
--     Übersicht, Personen (einladen, Rollen, aktiv/inaktiv, Authenticator zurücksetzen),
--     wer sieht was, Aktivitäten mit Namen.
--  3. Pro Person: letzte Anmeldung + was sie geändert hat. KEINE KI-Nutzung pro Person, KEINE Chat-Inhalte.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0012.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Zugriff vergeben: nur Admins
-- ---------------------------------------------------------------------
create or replace function public.can_manage_access(p_page uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (auth.jwt() ->> 'aal') = 'aal2'
     and public.is_admin()
     and (public.page_vault_root(p_page) is null or public.is_vault_member(p_page));
$$;

-- Wiederherstellen ist Bearbeiten (nicht Zugriff): wer direkt ändern darf
create or replace function public.wiki_restore_version(p_page uuid, p_version int, p_note text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v public.page_versions;
  v_path text;
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not public.can_direct_edit(p_page) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v from public.page_versions where page_id = p_page and version = p_version;
  if v.id is null then
    raise exception 'version not found';
  end if;
  perform set_config('wiki.note', coalesce(nullif(p_note, ''), 'Wiederhergestellt: Version ' || p_version), true);
  update public.pages set title = v.title, content_md = v.content_md, content_json = v.content_json
   where id = p_page returning path into v_path;
  perform public.wiki_reset_settings();
  return v_path;
end;
$$;

-- Vertraulichkeit aufheben: nur Admins, die eingetragen sind
create or replace function public.wiki_set_confidential(p_page uuid, p_on boolean, p_members uuid[] default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_members uuid[] := coalesce(p_members, '{}');
  v_root uuid := public.page_vault_root(p_page);
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_on then
    if v_root is not null then
      raise exception 'Seite liegt bereits in einem vertraulichen Bereich';
    end if;
    if cardinality(v_members) = 0 then
      raise exception 'Ein vertraulicher Bereich braucht mindestens eine Person';
    end if;
    if exists (select 1 from unnest(v_members) u where not exists (select 1 from public.profiles where id = u)) then
      raise exception 'unknown person';
    end if;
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

  if v_root is distinct from p_page or not public.is_vault_member(p_page) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform set_config('wiki.allow_confidential', 'on', true);
  update public.pages set confidential = false where id = p_page;
  perform set_config('wiki.allow_confidential', '', true);
  return false;
end;
$$;


-- ---------------------------------------------------------------------
-- 2. Hilfsfunktion: darf Person X die Seite sehen? (für „Wer sieht was“)
-- ---------------------------------------------------------------------
create or replace function public.wiki_can_view_as(p_page uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  with person as (
    select p.id, p.is_active,
           exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin') as admin
      from public.profiles p where p.id = p_user
  ), root as (select public.page_vault_root(p_page) as id)
  select coalesce((
    select case
      when not person.is_active then false
      when root.id is not null then exists (select 1 from public.page_access pa where pa.page_id = root.id and pa.user_id = p_user)
      else person.admin or exists (
        select 1 from public.page_access pa
         where pa.page_id = p_page
           and (pa.user_id = p_user
                or (pa.role is not null and exists (select 1 from public.user_roles r where r.user_id = p_user and r.role = pa.role)))
      )
    end
    from person, root
  ), false);
$$;
revoke execute on function public.wiki_can_view_as(uuid, uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Dashboard-Funktionen (alle: nur Admin + Authenticator-Code)
-- ---------------------------------------------------------------------
-- Übersicht
create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Europe/Berlin'))::date;
begin
  perform public.require_admin_aal2();
  return jsonb_build_object(
    'users_active',    (select count(*) from public.profiles where is_active),
    'users_inactive',  (select count(*) from public.profiles where not is_active),
    'admins',          (select count(distinct r.user_id) from public.user_roles r join public.profiles p on p.id = r.user_id where r.role = 'admin' and p.is_active),
    'invites_open',    (select count(*) from public.allowed_emails a where not exists (select 1 from public.profiles p where p.email = a.email)),
    'logins_7d',       (select count(*) from auth.users u join public.profiles p on p.id = u.id where p.is_active and u.last_sign_in_at > now() - interval '7 days'),
    'pages',           (select count(*) from public.pages where status = 'published'),
    'vault_areas',     (select count(*) from public.pages where confidential),
    'requests_open',   (select count(*) from public.page_change_requests where status = 'pending'),
    'changes_7d',      (select count(*) from public.audit_log where at > now() - interval '7 days' and actor is not null),
    'ai_questions_month', (select coalesce(sum(questions), 0) from public.ai_usage where day >= v_month),
    'ai_tokens_in_month', (select coalesce(sum(tokens_in), 0) from public.ai_usage where day >= v_month),
    'ai_tokens_out_month',(select coalesce(sum(tokens_out), 0) from public.ai_usage where day >= v_month),
    'ai_people_month', (select count(distinct user_id) from public.ai_usage where day >= v_month),
    'ai_chats',        (select count(*) from public.ai_chats)
  );
end;
$$;

-- Personen (registriert) mit Rollen, letzter Anmeldung, Authenticator, letzter Änderung
create or replace function public.admin_users()
returns table (
  id uuid, email text, full_name text, is_active boolean, roles text[], created_at timestamptz,
  last_sign_in_at timestamptz, has_mfa boolean, changes_30d int, last_change_at timestamptz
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
           (select max(a.at) from public.audit_log a where a.actor = p.id)
      from public.profiles p
      left join auth.users u on u.id = p.id
     order by p.is_active desc, coalesce(p.full_name, p.email);
end;
$$;

-- Offene Einladungen (freigeschaltet, noch nicht registriert)
create or replace function public.admin_invites()
returns table (email text, full_name text, roles text[], added_at timestamptz, added_by_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select a.email, a.full_name, array(select x from unnest(a.roles) x where x <> 'everyone'), a.added_at,
           (select coalesce(p.full_name, p.email) from public.profiles p where p.id = a.added_by)
      from public.allowed_emails a
     where not exists (select 1 from public.profiles p where p.email = a.email)
     order by a.added_at desc;
end;
$$;

-- Einladen (Freigabeliste)
create or replace function public.admin_invite(p_email text, p_name text, p_roles text[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_roles text[] := array(select distinct x from unnest(coalesce(p_roles, '{}') || array['everyone']) x);
begin
  perform public.require_admin_aal2();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid email';
  end if;
  if exists (select 1 from unnest(v_roles) x where not exists (select 1 from public.roles where key = x)) then
    raise exception 'unknown role';
  end if;
  if exists (select 1 from public.profiles where email = v_email) then
    raise exception 'already registered';
  end if;
  insert into public.allowed_emails (email, full_name, roles, added_by)
  values (v_email, nullif(trim(p_name), ''), v_roles, auth.uid())
  on conflict (email) do update set full_name = excluded.full_name, roles = excluded.roles, added_by = excluded.added_by;
end;
$$;

create or replace function public.admin_remove_invite(p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  delete from public.allowed_emails a
   where a.email = lower(trim(p_email))
     and not exists (select 1 from public.profiles p where p.email = a.email);
end;
$$;

-- Rollen einer Person setzen ("everyone" bleibt immer)
create or replace function public.admin_set_roles(p_user uuid, p_roles text[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_roles text[] := array(select distinct x from unnest(coalesce(p_roles, '{}') || array['everyone']) x);
begin
  perform public.require_admin_aal2();
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'unknown person';
  end if;
  if exists (select 1 from unnest(v_roles) x where not exists (select 1 from public.roles where key = x)) then
    raise exception 'unknown role';
  end if;
  if p_user = auth.uid() and not ('admin' = any (v_roles)) then
    raise exception 'Du kannst dir die Admin-Rolle nicht selbst entziehen';
  end if;
  delete from public.user_roles where user_id = p_user and role <> all (v_roles);
  insert into public.user_roles (user_id, role, granted_by)
  select p_user, x, auth.uid() from unnest(v_roles) x
  on conflict do nothing;
  if not exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id where r.role = 'admin' and p.is_active) then
    raise exception 'Es muss mindestens ein aktiver Admin bleiben';
  end if;
end;
$$;

-- Aktiv / inaktiv (inaktiv = keine Anmeldung mehr, sofort abgemeldet)
create or replace function public.admin_set_active(p_user uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  if p_user = auth.uid() then
    raise exception 'Du kannst dich nicht selbst deaktivieren';
  end if;
  update public.profiles set is_active = p_active where id = p_user;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = p_user;
  if not p_active then
    delete from auth.sessions where user_id = p_user;
  end if;
  if not exists (select 1 from public.user_roles r join public.profiles p on p.id = r.user_id where r.role = 'admin' and p.is_active) then
    raise exception 'Es muss mindestens ein aktiver Admin bleiben';
  end if;
end;
$$;

-- Authenticator zurücksetzen (Handy verloren): beim nächsten Anmelden neu einrichten
create or replace function public.admin_reset_mfa(p_user uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  if p_user = auth.uid() then
    raise exception 'Den eigenen Authenticator setzt ein anderer Admin zurück';
  end if;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.sessions where user_id = p_user;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (auth.uid(), 'mfa_reset', 'profiles', p_user::text, jsonb_build_object('user', p_user));
end;
$$;

-- Wer sieht was: alle Seiten (die der Admin selbst sehen darf) mit Zugriff
create or replace function public.admin_page_access()
returns table (id uuid, parent_id uuid, path text, title text, status text, confidential boolean, sort_order int,
               view_roles text[], view_users text[], editor_roles text[])
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select p.id, p.parent_id, p.path, p.title, p.status::text, p.confidential, p.position,
           coalesce((select array_agg(pa.role order by pa.role) from public.page_access pa where pa.page_id = p.id and pa.role is not null), '{}'),
           coalesce((select array_agg(coalesce(pr.full_name, pr.email) order by pr.full_name) from public.page_access pa join public.profiles pr on pr.id = pa.user_id where pa.page_id = p.id), '{}'),
           coalesce((select array_agg(e.role order by e.role) from public.page_editors e where e.page_id = p.id), '{}')
      from public.pages p
     where public.can_view_page(p.id)
     order by p.path;
end;
$$;

-- Vertrauliche Bereiche, in die der Admin NICHT eingetragen ist (nur Anzahl – keine Namen)
create or replace function public.admin_hidden_vaults()
returns int
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return (select count(*) from public.pages p where p.confidential and not public.is_vault_member(p.id));
end;
$$;

-- Welche Seiten sieht Person X? (nur Seiten, die der Admin selbst sehen darf; 🔒 sonst nur als Anzahl)
create or replace function public.admin_user_pages(p_user uuid)
returns table (id uuid, path text, title text, hidden_count int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select p.id, p.path, p.title, null::int
      from public.pages p
     where p.status = 'published' and public.can_view_page(p.id) and public.wiki_can_view_as(p.id, p_user)
    union all
    select null, null, null,
           (select count(*)::int from public.pages p
             where p.status = 'published' and not public.can_view_page(p.id) and public.wiki_can_view_as(p.id, p_user))
    order by 2 nulls last;
end;
$$;

-- Aktivitäten: wer hat was wann geändert. Seitentitel nur, wenn der Admin die Seite sehen darf.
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

do $$
declare f text;
begin
  foreach f in array array[
    'admin_overview()', 'admin_users()', 'admin_invites()', 'admin_invite(text, text, text[])',
    'admin_remove_invite(text)', 'admin_set_roles(uuid, text[])', 'admin_set_active(uuid, boolean)',
    'admin_reset_mfa(uuid)', 'admin_page_access()', 'admin_hidden_vaults()', 'admin_user_pages(uuid)',
    'admin_activity(uuid, bigint, int)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
