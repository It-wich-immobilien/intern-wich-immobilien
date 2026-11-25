-- =====================================================================
-- intern-wich-immobilien – Protokoll: Wer hat welche onOffice-Kundendaten angesehen? (WICH-3.4)
--
--  * Die Objektseite zeigt jetzt Kundendaten live aus onOffice (Eigentümer, Interessenten, Maklerbuch,
--    E-Mail-Texte, interne Dateien). Gespeichert wird davon NICHTS – aber DSGVO-üblich wird festgehalten,
--    WER WANN WAS angesehen hat (nur Objekt-ID + Bereich, keine Kundendaten im Protokoll).
--  * Steht im bestehenden audit_log (action = 'onoffice_view'), sichtbar für Admins.
--  * Gleiche Person + gleicher Bereich + gleiches Objekt innerhalb von 10 Minuten wird nur einmal eingetragen.
--  * Eigene Liste für Admins (admin_onoffice_views → Admin → Einsicht Kundendaten); im allgemeinen
--    Aktivitäten-Verlauf erscheinen diese Einträge nicht, damit er übersichtlich bleibt.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0027.
-- =====================================================================

create index if not exists audit_log_onoffice_view_idx
  on public.audit_log (actor, entity_id, at desc) where action = 'onoffice_view';

create or replace function public.log_onoffice_view(p_what text, p_estate text, p_detail text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed';
  end if;
  if p_what not in ('objekt', 'interessenten', 'maklerbuch', 'maklerbuch_eintrag', 'datei', 'aufgaben', 'termine', 'statistik') then
    raise exception 'unknown area';
  end if;
  if p_estate !~ '^\d{1,10}$' or (p_detail is not null and p_detail !~ '^\d{1,12}$') then
    raise exception 'bad id';
  end if;
  if exists (
    select 1 from public.audit_log
     where action = 'onoffice_view' and actor = auth.uid() and entity_id = p_estate
       and details ->> 'what' = p_what and coalesce(details ->> 'detail', '') = coalesce(p_detail, '')
       and at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (auth.uid(), 'onoffice_view', 'onoffice_estate', p_estate,
          jsonb_strip_nulls(jsonb_build_object('what', p_what, 'detail', p_detail)));
end;
$$;

revoke all on function public.log_onoffice_view(text, text, text) from public, anon;
grant execute on function public.log_onoffice_view(text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Admin: Liste „Einsicht Kundendaten“ (wer, wann, welches Objekt, welcher Bereich)
create or replace function public.admin_onoffice_views(p_estate text default null, p_user uuid default null,
                                                       p_before bigint default null, p_limit int default 100)
returns table (id bigint, at timestamptz, actor uuid, actor_name text, estate text, what text, detail text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select a.id, a.at, a.actor,
           (select coalesce(pr.full_name, pr.email) from public.profiles pr where pr.id = a.actor),
           a.entity_id, a.details ->> 'what', a.details ->> 'detail'
      from public.audit_log a
     where a.action = 'onoffice_view'
       and (p_estate is null or a.entity_id = p_estate)
       and (p_user is null or a.actor = p_user)
       and (p_before is null or a.id < p_before)
     order by a.id desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;
revoke all on function public.admin_onoffice_views(text, uuid, bigint, int) from public, anon;
grant execute on function public.admin_onoffice_views(text, uuid, bigint, int) to authenticated;

-- ---------------------------------------------------------------------
-- Aktivitäten-Verlauf (wie 0016) – ohne die Einsicht-Einträge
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
         and a.entity not in ('ai_chats', 'ai_messages', 'ai_usage', 'notifications', 'onoffice_estate')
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
