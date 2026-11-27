-- =====================================================================
-- 0038 – IT-Tickets bekommen automatisch eine verantwortliche Person (WICH-6.2)
-- =====================================================================
-- Entscheidung Caleb, 27.11.2026: Alle IT-Tickets (Formular „Problem melden“ und KI-Chat) gehen an die
-- IT-Zuständige Person (Einstellung app_settings.it_assignee, Start: Caleb James). Nur sie wird über neue
-- IT-Tickets benachrichtigt. Ist die Einstellung leer oder die Person nicht mehr aktiv: wie bisher
-- an alle Admins, ohne verantwortliche Person.
-- Ändern (Admin, SQL Editor):
--   update public.app_settings set value = to_jsonb('<profil-id>'::text) where key = 'it_assignee';
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0037.
-- =====================================================================

-- 1. Einstellung, Start: Caleb (in jedem Projekt über die E-Mail gefunden; fehlt das Konto, bleibt sie leer)
insert into public.app_settings (key, value)
select 'it_assignee', to_jsonb(p.id::text)
  from public.profiles p
 where lower(p.email) = 'james@wich-immobilien.de'
on conflict (key) do nothing;

-- 2. Wer ist für IT zuständig? (aktive Person aus der Einstellung, sonst null)
create or replace function public.it_assignee()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select pr.id
    from public.app_settings s
    join public.profiles pr on pr.id::text = (s.value #>> '{}') and pr.is_active
   where s.key = 'it_assignee';
$$;
revoke all on function public.it_assignee() from public, anon;
grant execute on function public.it_assignee() to authenticated, service_role;

-- 3. Problem melden: mit verantwortlicher Person, Benachrichtigung nur an sie
create or replace function public.it_report(
  p_title text, p_description text, p_category text, p_answers jsonb, p_priority text, p_as uuid default null, p_confidential boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_it  uuid := public.it_assignee();
  v public.it_tickets;
begin
  insert into public.it_tickets (series, title, description, category, answers, priority, reporter, assignee, created_by, confidential)
  values ('IT', trim(p_title), coalesce(p_description, ''), p_category, coalesce(p_answers, '{}'::jsonb),
          coalesce(p_priority, 'normal'), v_who, v_it, auth.uid(), coalesce(p_confidential, false))
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (v.id, auth.uid(), nullif(v_who, auth.uid()), 'created', v.priority);
  perform public.notify_ticket(case when v_it is not null then array[v_it] else public.active_admin_ids() end,
                               'ticket_new', v.id, auth.uid());
  perform public.it_log('ticket_report', v.id, v_who);
  return jsonb_build_object('id', v.id, 'key', v.key);
end;
$$;
revoke all on function public.it_report(text, text, text, jsonb, text, uuid, boolean) from public, anon;
grant execute on function public.it_report(text, text, text, jsonb, text, uuid, boolean) to authenticated, service_role;
