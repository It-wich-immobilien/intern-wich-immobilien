-- 0082 Marketing "Plan" › Woche and › Wo es hängt (WICH-7.8, after Niclas's Fassung 6, module "Plan").
--
-- The page shows all open marketing work: AI team tickets (it_tickets with team_task) and the human tasks that were
-- started from "Vorschläge aus den Zahlen". It needs two things the person may not see through row security:
--   1. the open tasks from suggestions of EVERYBODY (Heute only shows my own),
--   2. since when each open AI ticket is in its current step (last 'route_step' event) – "waiting since".
-- marketing_plan_basis() returns both. Admins only (the Plan tab is admin-only, like Heute and KPIs).
-- No customer data: titles, due dates, people ids, timestamps.

create or replace function public.marketing_plan_basis()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tasks jsonb;
  v_seit  jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not_allowed';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'key', t.key, 'title', t.title, 'due_date', t.due_date, 'assignee', t.assignee,
           'status', t.status, 'created_at', t.created_at, 'updated_at', t.updated_at)
           order by t.due_date nulls last, t.created_at), '[]'::jsonb)
    into v_tasks
    from public.it_tickets t
   where t.team_task is null
     and t.deleted_at is null
     and t.status <> 'erledigt'
     and t.key in (select s.ticket_key from public.kennzahlen_vorschlag_status s where s.ticket_key is not null);

  -- open AI tickets: time of the last step change (falls back to created_at in the app)
  select coalesce(jsonb_object_agg(x.ticket_id, x.seit), '{}'::jsonb)
    into v_seit
    from (select e.ticket_id, max(e.at) as seit
            from public.it_ticket_events e
            join public.it_tickets t on t.id = e.ticket_id
           where (e.kind like 'route\_%' or e.kind = 'created')
             and t.team_task is not null
             and t.deleted_at is null
             and t.route_step <> 'erledigt'
           group by e.ticket_id) x;

  return jsonb_build_object('aufgaben', v_tasks, 'seit', v_seit);
end;
$$;
revoke all on function public.marketing_plan_basis() from public, anon;
grant execute on function public.marketing_plan_basis() to authenticated, service_role;

notify pgrst, 'reload schema';
