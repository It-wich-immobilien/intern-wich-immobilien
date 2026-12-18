-- =====================================================================
-- intern-wich-immobilien – WICH-7.4 Ausführungsdienst für das KI-Team (Theo, Paula)
--
-- Der Python-Dienst deploy/ki_team_dienst.py (auf dem Server, jede Minute) holt Arbeit, lässt die KI arbeiten
-- und meldet das Ergebnis über ki_route_report (0049) – wie der Test-Knopf, nur echt.
--
--  * Schalter: das ganze Team und jeder Assistent einzeln. Nach dem Update ist ALLES AUS (Entscheidung Caleb);
--    ein Admin schaltet auf /ki-team/steuerung ein.
--  * Budget: 20 € im Monat (Entscheidung Caleb 02.12.2026, Bestätigung Niclas ausstehend). OpenRouter rechnet
--    in US-Dollar ab; usd_to_eur rechnet um (änderbar). Ist das Budget erreicht, bekommt der Dienst keine Arbeit mehr.
--  * ki_runs: jeder Lauf mit Assistent, Ticket, Modell, Tokens, echten Kosten, Dauer, Ergebnis oder Fehler.
--    Keine Inhalte – nur Zahlen und die Meldung.
--  * Beanspruchen: route_claimed_at verhindert, dass zwei Läufe dieselbe Aufgabe bearbeiten. Nach 10 Minuten
--    ohne Meldung gilt die Aufgabe wieder als frei. Drei Fehler in einer Stunde → die Aufgabe ruht eine Stunde
--    (kein Endlos-Kosten-Kreis).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0052.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Schalter, Budget, Läufe
-- ---------------------------------------------------------------------
create table if not exists public.ki_team_settings (
  id             int primary key default 1 check (id = 1),
  enabled        boolean not null default false,
  budget_eur     numeric(10, 2) not null default 20 check (budget_eur >= 0),
  usd_to_eur     numeric(6, 4) not null default 0.92 check (usd_to_eur > 0),
  updated_by     uuid references public.profiles (id) on delete set null,
  updated_at     timestamptz not null default now()
);
insert into public.ki_team_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.ki_assistant_settings (
  agent       text primary key check (agent ~ '^[a-z0-9_-]{1,40}$'),
  enabled     boolean not null default false,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);
insert into public.ki_assistant_settings (agent) values ('theo'), ('paula') on conflict (agent) do nothing;

create table if not exists public.ki_runs (
  id           bigserial primary key,
  agent        text not null,
  ticket_id    uuid references public.it_tickets (id) on delete set null,
  step         text,
  model        text,
  tokens_in    int,
  tokens_out   int,
  cost_usd     numeric(12, 6) not null default 0,
  duration_ms  int,
  outcome      text not null,            -- fertig · angabe_fehlt · wissen_fehlt · nicht_meine · fehler
  error        text,
  created_at   timestamptz not null default now()
);
create index if not exists ki_runs_created_idx on public.ki_runs (created_at desc);
create index if not exists ki_runs_ticket_idx on public.ki_runs (ticket_id, created_at desc);

alter table public.ki_team_settings enable row level security;
alter table public.ki_assistant_settings enable row level security;
alter table public.ki_runs enable row level security;
-- keine Richtlinien: lesen und ändern nur über die Funktionen unten
revoke all on public.ki_team_settings, public.ki_assistant_settings, public.ki_runs from anon, authenticated;
grant all on public.ki_team_settings, public.ki_assistant_settings, public.ki_runs to service_role;
grant usage, select on sequence public.ki_runs_id_seq to service_role;

alter table public.it_tickets add column if not exists route_claimed_at timestamptz;

-- ---------------------------------------------------------------------
-- 2. Beanspruchung endet, sobald der Weg weitergeht oder wartet (0049-Hilfen, ergänzt)
-- ---------------------------------------------------------------------
create or replace function public.ki_route_move(p_ticket uuid, p_step text, p_actor uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.it_tickets;
  v_status text := case p_step when 'freigabe' then 'pruefung' when 'erledigt' then 'erledigt' else 'in_arbeit' end;
begin
  select * into o from public.it_tickets where id = p_ticket for update;
  perform set_config('app.route', '1', true);
  update public.it_tickets
     set route_step = p_step, status = v_status, route_waiting = null, route_question = null,
         route_claimed_at = null,
         done_at = case when v_status = 'erledigt' then coalesce(done_at, now()) else null end,
         updated_at = now()
   where id = p_ticket;
  perform set_config('app.route', '', true);
  if o.route_step is distinct from p_step then
    insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
    values (p_ticket, p_actor, 'route_step', o.route_step, p_step);
  end if;
end;
$$;

create or replace function public.ki_route_wait(p_ticket uuid, p_kind text, p_question text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('app.route', '1', true);
  update public.it_tickets
     set route_waiting = p_kind, route_question = left(p_question, 2000), status = 'wartet',
         route_claimed_at = null, updated_at = now()
   where id = p_ticket;
  perform set_config('app.route', '', true);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Budget dieses Monats (Kalendermonat, deutsche Zeit)
-- ---------------------------------------------------------------------
create or replace function public.ki_budget_state()
returns table (spent_usd numeric, spent_eur numeric, budget_eur numeric, exceeded boolean)
language sql stable security definer set search_path = ''
as $$
  with s as (select * from public.ki_team_settings where id = 1),
       c as (select coalesce(sum(cost_usd), 0) as usd from public.ki_runs
              where created_at >= date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin')
  select c.usd, round(c.usd * s.usd_to_eur, 2), s.budget_eur, c.usd * s.usd_to_eur >= s.budget_eur
    from s, c;
$$;

-- ---------------------------------------------------------------------
-- 4. Für den Dienst (nur geheimer Schlüssel)
-- ---------------------------------------------------------------------
-- Arbeit: Team an, Budget nicht erreicht, Assistent an, nicht wartend, nicht beansprucht, nicht 3 Fehler in 1 Stunde
create or replace function public.ki_work_todo(p_limit int default 5)
returns table (ticket_id uuid, ticket_key text, team_task int, step text, agent text)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.key, t.team_task, t.route_step,
         case t.route_step when 'ki' then t.route_writer else t.route_checker end
    from public.it_tickets t
    join public.ki_assistant_settings a
      on a.agent = case t.route_step when 'ki' then t.route_writer else t.route_checker end and a.enabled
   where (select enabled from public.ki_team_settings where id = 1)
     and not (select exceeded from public.ki_budget_state())
     and t.route_step in ('ki', 'pruefung')
     and t.route_waiting is null
     and t.deleted_at is null
     and (t.route_claimed_at is null or t.route_claimed_at < now() - interval '10 minutes')
     and (select count(*) from public.ki_runs r
           where r.ticket_id = t.id and r.outcome = 'fehler' and r.created_at > now() - interval '1 hour') < 3
   order by t.updated_at
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

-- Aufgabe beanspruchen: true nur, wenn sie noch frei ist und dieser Assistent dran ist
create or replace function public.ki_work_claim(p_ticket uuid, p_agent text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  update public.it_tickets t
     set route_claimed_at = now()
   where t.id = p_ticket
     and t.route_waiting is null and t.deleted_at is null
     and p_agent = case t.route_step when 'ki' then t.route_writer when 'pruefung' then t.route_checker end
     and (t.route_claimed_at is null or t.route_claimed_at < now() - interval '10 minutes');
  get diagnostics n = row_count;
  return n = 1;
end;
$$;

-- Lauf protokollieren (nach jeder Antwort der KI, auch bei Fehlern)
create or replace function public.ki_run_log(
  p_agent text, p_ticket uuid, p_step text, p_model text, p_tokens_in int, p_tokens_out int,
  p_cost_usd numeric, p_duration_ms int, p_outcome text, p_error text default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.ki_runs (agent, ticket_id, step, model, tokens_in, tokens_out, cost_usd, duration_ms, outcome, error)
  values (p_agent, p_ticket, p_step, p_model, p_tokens_in, p_tokens_out, coalesce(p_cost_usd, 0), p_duration_ms,
          p_outcome, left(p_error, 1000));
$$;

-- Bei einem Fehler: Beanspruchung sofort aufheben (der nächste Lauf darf es wieder versuchen)
create or replace function public.ki_work_release(p_ticket uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.it_tickets set route_claimed_at = null where id = p_ticket;
$$;

-- ---------------------------------------------------------------------
-- 5. Für Admins: /ki-team/steuerung
-- ---------------------------------------------------------------------
create or replace function public.ki_control_get()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return jsonb_build_object(
    'team', (select to_jsonb(s) - 'id' from public.ki_team_settings s where id = 1),
    'assistants', (select coalesce(jsonb_agg(to_jsonb(a) order by a.agent), '[]') from public.ki_assistant_settings a),
    'budget', (select to_jsonb(b) from public.ki_budget_state() b),
    'by_agent', (select coalesce(jsonb_agg(x), '[]') from (
        select agent, count(*) as runs, round(sum(cost_usd), 4) as cost_usd,
               count(*) filter (where outcome = 'fehler') as errors
          from public.ki_runs
         where created_at >= date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'
         group by agent) x),
    'runs', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
        select r.id, r.agent, t.key as ticket_key, r.step, r.model, r.tokens_in, r.tokens_out, r.cost_usd,
               r.duration_ms, r.outcome, r.error, r.created_at
          from public.ki_runs r left join public.it_tickets t on t.id = r.ticket_id
         order by r.created_at desc limit 50) x)
  );
end;
$$;

create or replace function public.ki_control_set_team(p_enabled boolean, p_budget_eur numeric default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  perform public.require_admin_aal2();
  update public.ki_team_settings
     set enabled = coalesce(p_enabled, enabled),
         budget_eur = coalesce(p_budget_eur, budget_eur),
         updated_by = v_me, updated_at = now()
   where id = 1;
  insert into public.audit_log (actor, action, entity, entity_id, new_data)
  values (v_me, 'ki_team_settings', 'ki_team_settings', '1',
          jsonb_build_object('enabled', p_enabled, 'budget_eur', p_budget_eur));
end;
$$;

create or replace function public.ki_control_set_assistant(p_agent text, p_enabled boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  perform public.require_admin_aal2();
  insert into public.ki_assistant_settings (agent, enabled, updated_by, updated_at)
  values (p_agent, coalesce(p_enabled, false), v_me, now())
  on conflict (agent) do update set enabled = excluded.enabled, updated_by = v_me, updated_at = now();
  insert into public.audit_log (actor, action, entity, entity_id, new_data)
  values (v_me, 'ki_assistant_settings', 'ki_assistant_settings', p_agent, jsonb_build_object('enabled', p_enabled));
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Rechte
-- ---------------------------------------------------------------------
revoke all on function public.ki_budget_state() from public, anon, authenticated;
revoke all on function public.ki_work_todo(int) from public, anon, authenticated;
revoke all on function public.ki_work_claim(uuid, text) from public, anon, authenticated;
revoke all on function public.ki_run_log(text, uuid, text, text, int, int, numeric, int, text, text) from public, anon, authenticated;
revoke all on function public.ki_work_release(uuid) from public, anon, authenticated;
revoke all on function public.ki_control_get() from public, anon;
revoke all on function public.ki_control_set_team(boolean, numeric) from public, anon;
revoke all on function public.ki_control_set_assistant(text, boolean) from public, anon;

grant execute on function public.ki_budget_state() to service_role;
grant execute on function public.ki_work_todo(int) to service_role;
grant execute on function public.ki_work_claim(uuid, text) to service_role;
grant execute on function public.ki_run_log(text, uuid, text, text, int, int, numeric, int, text, text) to service_role;
grant execute on function public.ki_work_release(uuid) to service_role;
grant execute on function public.ki_control_get() to authenticated, service_role;
grant execute on function public.ki_control_set_team(boolean, numeric) to authenticated, service_role;
grant execute on function public.ki_control_set_assistant(text, boolean) to authenticated, service_role;
