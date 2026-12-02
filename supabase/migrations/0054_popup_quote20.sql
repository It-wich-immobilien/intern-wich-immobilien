-- =====================================================================
-- intern-wich-immobilien – Pop-up-Benachrichtigungen, Erstfreigabe-Quote über die letzten 20 (02.12.2026)
--
--  * notifications_mark_one(p_id): eine eigene Benachrichtigung als gelesen markieren – beim Klick auf das
--    Pop-up (components/shell/NotificationToasts.tsx). Nur mit Authenticator, wie notifications_mark_read (0010).
--  * ki_route_stats: Erstfreigabe-Quote je Aufgabe über die letzten 20 freigegebenen Tickets statt über alle
--    seit Start (Wunsch Niclas, 01.12.2026). „approved“ = Anzahl dieser bis zu 20, „first_pass“ = davon beim
--    ersten Mal freigegeben; „open“ = alle noch nicht erledigten.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0053.
-- =====================================================================

create or replace function public.notifications_mark_one(p_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.notifications set read_at = now()
   where id = p_id and user_id = auth.uid() and read_at is null and (auth.jwt() ->> 'aal') = 'aal2';
$$;
revoke all on function public.notifications_mark_one(uuid) from public, anon;
grant execute on function public.notifications_mark_one(uuid) to authenticated;

create or replace function public.ki_route_stats()
returns table (team_task int, approved int, first_pass int, open int)
language sql stable security definer set search_path = ''
as $$
  with base as (
    select t.team_task, t.route_approved_at, t.route_first_pass, t.route_step,
           row_number() over (partition by t.team_task order by t.route_approved_at desc nulls last) as rn
      from public.it_tickets t
     where t.team_task is not null and t.deleted_at is null and t.parent_id is null
  )
  select team_task,
         count(*) filter (where route_approved_at is not null and rn <= 20)::int,
         count(*) filter (where route_approved_at is not null and rn <= 20 and route_first_pass)::int,
         count(*) filter (where route_step <> 'erledigt')::int
    from base
   group by team_task;
$$;
