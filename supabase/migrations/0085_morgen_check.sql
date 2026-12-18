-- =====================================================================
-- intern-wich-immobilien – Morning check (Caleb 09.12.2026): did the automatic jobs run?
--
--  Instead of reading the server logs every morning, the app checks whether each automatic job left fresh data:
--    meta        Meta fetch (04:20)          meta_ads.updated_at (every ad is written each run), yesterday in meta_ads_daily
--    vibetrack   VibeTrack fetch (04:35)     vibetrack_triggers.updated_at (written each run)
--    onoffice    onOffice mandates (04:50)   onoffice_auftraege.synced_at
--    akquise     Akquise copy (every 30 min) akquise_kopie_laeufe (0084)
--    ki          AI service (every minute)   AI tickets in "writing"/"checking" whose last step is older than 30 minutes;
--                                            errors of the last 24 hours in ki_runs
--    anton       Anton's Monday review       ticket of task 9 created this week (from Monday 07:00 on)
--  Status: ok · warn · fail. Nightly jobs: ok if the last run is less than 26 hours ago.
--
--  morgen_check()          list for /admin/morgen-check and the dashboard card (admins only)
--  morgen_check_abo(bool)  "notify me in the morning if something is red" – per admin, nobody by default
--  morgen_check_melden()   called by deploy/morgen_check.py at 06:50: one notification per subscriber, only if
--                          something is warn/fail (service role only)
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0084.
-- =====================================================================

create table if not exists public.morgen_check_abo (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  seit     timestamptz not null default now()
);
alter table public.morgen_check_abo enable row level security;
revoke all on table public.morgen_check_abo from anon, authenticated;
grant all on table public.morgen_check_abo to service_role;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check'));

-- the checks themselves (no rights check; called by the two functions below)
create or replace function public.morgen_check_liste()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_now      timestamptz := now();
  v_heute    date := (now() at time zone 'Europe/Berlin')::date;
  v_montag   date := (date_trunc('week', now() at time zone 'Europe/Berlin'))::date;
  v_t        timestamptz;
  v_d        date;
  v_n        int;
  v_e        int;
  v_res      jsonb := '[]'::jsonb;
  v_st       text;
begin
  -- nightly: ok if the last run is less than 26 hours ago
  -- Meta
  select max(updated_at) into v_t from public.meta_ads;
  select max(day) into v_d from public.meta_ads_daily;
  v_st := case when v_t is null then 'fail' when v_t < v_now - interval '26 hours' then 'fail'
               when v_d is null or v_d < v_heute - 2 then 'warn' else 'ok' end;
  v_res := v_res || jsonb_build_object('key', 'meta', 'status', v_st, 'zuletzt', v_t, 'detail', v_d);

  -- VibeTrack
  select max(updated_at) into v_t from public.vibetrack_triggers;
  v_st := case when v_t is null or v_t < v_now - interval '26 hours' then 'fail' else 'ok' end;
  v_res := v_res || jsonb_build_object('key', 'vibetrack', 'status', v_st, 'zuletzt', v_t,
                                       'detail', (select max(ts) from public.vibetrack_conversions));

  -- onOffice mandates
  select max(synced_at) into v_t from public.onoffice_auftraege;
  v_st := case when v_t is null or v_t < v_now - interval '26 hours' then 'fail' else 'ok' end;
  v_res := v_res || jsonb_build_object('key', 'onoffice', 'status', v_st, 'zuletzt', v_t,
                                       'detail', (select count(*) from public.onoffice_auftraege));

  -- Akquise copy: every 30 minutes; a note in one of the tables = warn
  select max(gelaufen_at), count(*) filter (where fehler is not null) into v_t, v_e from public.akquise_kopie_laeufe;
  v_st := case when v_t is null or v_t < v_now - interval '70 minutes' then 'fail' when v_e > 0 then 'warn' else 'ok' end;
  v_res := v_res || jsonb_build_object('key', 'akquise', 'status', v_st, 'zuletzt', v_t, 'detail', v_e);

  -- AI service: stuck tickets (writing/checking, last step older than 30 minutes) and errors in the last 24 hours
  select count(*) into v_n
    from public.it_tickets t
   where t.team_task is not null and t.deleted_at is null and t.route_waiting is null
     and t.route_step in ('ki', 'pruefung')
     and coalesce((select max(e.at) from public.it_ticket_events e where e.ticket_id = t.id), t.updated_at) < v_now - interval '30 minutes';
  select count(*) into v_e from public.ki_runs where outcome = 'fehler' and created_at > v_now - interval '24 hours';
  select max(created_at) into v_t from public.ki_runs;
  v_st := case when v_n > 0 then 'fail' when v_e > 0 then 'warn' else 'ok' end;
  v_res := v_res || jsonb_build_object('key', 'ki', 'status', v_st, 'zuletzt', v_t, 'detail', jsonb_build_object('haengt', v_n, 'fehler', v_e));

  -- Anton's Monday review: from Monday 07:00 on there must be a task-9 ticket from this week
  select max(created_at) into v_t from public.it_tickets where team_task = 9 and route_writer = 'anton' and deleted_at is null;
  v_st := case
            when v_heute = v_montag and (now() at time zone 'Europe/Berlin')::time < time '07:00' then 'ok'
            when v_t is null or (v_t at time zone 'Europe/Berlin')::date < v_montag then 'fail'
            else 'ok' end;
  v_res := v_res || jsonb_build_object('key', 'anton', 'status', v_st, 'zuletzt', v_t, 'detail', null);

  return v_res;
end;
$$;
revoke all on function public.morgen_check_liste() from public, anon, authenticated;
grant execute on function public.morgen_check_liste() to service_role;

-- for the page and the dashboard card: the checks + whether I am subscribed (admins only)
create or replace function public.morgen_check()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object('checks', public.morgen_check_liste(),
                            'abo', exists (select 1 from public.morgen_check_abo where user_id = auth.uid()));
end;
$$;
revoke all on function public.morgen_check() from public, anon;
grant execute on function public.morgen_check() to authenticated, service_role;

create or replace function public.morgen_check_abo(p_an boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not_allowed';
  end if;
  if p_an then
    insert into public.morgen_check_abo (user_id) values (auth.uid()) on conflict do nothing;
  else
    delete from public.morgen_check_abo where user_id = auth.uid();
  end if;
end;
$$;
revoke all on function public.morgen_check_abo(boolean) from public, anon;
grant execute on function public.morgen_check_abo(boolean) to authenticated, service_role;

-- 06:50 by deploy/morgen_check.py: one notification per subscriber if anything is warn/fail. Returns the number of problems.
create or replace function public.morgen_check_melden()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_list  jsonb := public.morgen_check_liste();
  v_bad   text[];
begin
  select array_agg(case x ->> 'key' when 'meta' then 'Meta-Abruf' when 'vibetrack' then 'VibeTrack' when 'onoffice' then 'onOffice-Aufträge'
                                    when 'akquise' then 'Akquise-Kopie' when 'ki' then 'KI-Dienst' when 'anton' then 'Antons Montags-Bewertung'
                                    else x ->> 'key' end)
    into v_bad from jsonb_array_elements(v_list) x where x ->> 'status' in ('warn', 'fail');
  if v_bad is null then
    return 0;
  end if;
  insert into public.notifications (user_id, kind, title)
  select a.user_id, 'morgen_check', 'Morgen-Check: ' || array_to_string(v_bad, ', ') || ' – bitte ansehen'
    from public.morgen_check_abo a
    join public.profiles p on p.id = a.user_id and p.is_active
   where exists (select 1 from public.user_roles r where r.user_id = a.user_id and r.role = 'admin');
  return cardinality(v_bad);
end;
$$;
revoke all on function public.morgen_check_melden() from public, anon, authenticated;
grant execute on function public.morgen_check_melden() to service_role;

notify pgrst, 'reload schema';
