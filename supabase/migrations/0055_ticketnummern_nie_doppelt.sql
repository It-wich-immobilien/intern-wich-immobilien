-- =====================================================================
-- intern-wich-immobilien – ticket numbers are never given out twice (decision Caleb, 03.12.2026)
--
--  * Until now a new ticket got "highest existing number + 1". Gaps in the middle were never refilled, but if the
--    NEWEST ticket was deleted and purged from the bin after 30 days (0047), its number came back
--    (WICH-17 deleted + purged → the next ticket was WICH-17 again). Commits, the decision log, e-mails and links
--    with WICH-17 would then point to a different ticket.
--  * Now: one counter per series (it_ticket_counters) and one per main ticket for sub-tasks
--    (it_ticket_sub_counters). They only go up. The next number is the highest of: counter, highest existing
--    number, highest moved number (old_key, 0045) – plus 1. Gaps stay gaps.
--  * The nightly copy prod → dev inserts tickets with their numbers and without triggers; because the existing
--    numbers are always included, the counters cannot fall behind.
--  * No change on the screens.
--
-- Run:  npx supabase db push --remote   (in the main folder; first wich-dev, then wich-prod)
-- Needs 0001–0054.
-- =====================================================================

-- 1. Counters (only the numbering functions write here; no direct access for users)
create table if not exists public.it_ticket_counters (
  series      text primary key,
  last_number int not null check (last_number >= 0)
);
create table if not exists public.it_ticket_sub_counters (
  parent_id   uuid primary key references public.it_tickets (id) on delete cascade,
  last_sub    int not null check (last_sub >= 0)
);
alter table public.it_ticket_counters enable row level security;
alter table public.it_ticket_sub_counters enable row level security;
revoke all on public.it_ticket_counters, public.it_ticket_sub_counters from anon, authenticated;
grant all on public.it_ticket_counters, public.it_ticket_sub_counters to service_role;

-- start values: what exists today (including moved numbers in old_key)
insert into public.it_ticket_counters (series, last_number)
select s.series, max(s.n)
  from (
    select series, number as n from public.it_tickets where parent_id is null
    union all
    select split_part(old_key, '-', 1), split_part(old_key, '-', 2)::int
      from public.it_tickets where old_key ~ '^[A-Z]+-\d+$'
  ) s
 group by s.series
on conflict (series) do update set last_number = greatest(public.it_ticket_counters.last_number, excluded.last_number);

insert into public.it_ticket_sub_counters (parent_id, last_sub)
select parent_id, max(sub_number) from public.it_tickets where parent_id is not null and sub_number is not null group by parent_id
on conflict (parent_id) do update set last_sub = greatest(public.it_ticket_sub_counters.last_sub, excluded.last_sub);

-- 2. Next main number of a series (call only inside a transaction; locks the series)
create or replace function public.it_next_number(p_series text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v int;
begin
  perform pg_advisory_xact_lock(hashtext('it_tickets_' || p_series));
  select greatest(
           coalesce((select last_number from public.it_ticket_counters where series = p_series), 0),
           coalesce((select max(number) from public.it_tickets where series = p_series and parent_id is null), 0),
           coalesce((select max(split_part(old_key, '-', 2)::int) from public.it_tickets
                      where old_key ~ ('^' || p_series || '-\d+$')), 0)
         ) + 1
    into v;
  insert into public.it_ticket_counters (series, last_number) values (p_series, v)
  on conflict (series) do update set last_number = excluded.last_number;
  return v;
end;
$$;
revoke all on function public.it_next_number(text) from public, anon, authenticated;
grant execute on function public.it_next_number(text) to service_role;

-- 3. Numbering trigger (as 0045, now with the counters)
create or replace function public.it_tickets_number()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  p public.it_tickets;
begin
  if new.parent_id is not null then
    select * into p from public.it_tickets where id = new.parent_id;
    perform pg_advisory_xact_lock(hashtext('it_tickets_sub_' || new.parent_id::text));
    new.number := p.number;
    select greatest(
             coalesce((select last_sub from public.it_ticket_sub_counters where parent_id = new.parent_id), 0),
             coalesce((select max(sub_number) from public.it_tickets where parent_id = new.parent_id), 0)
           ) + 1
      into new.sub_number;
    insert into public.it_ticket_sub_counters (parent_id, last_sub) values (new.parent_id, new.sub_number)
    on conflict (parent_id) do update set last_sub = excluded.last_sub;
  elsif new.number is null then
    new.number := public.it_next_number(new.series);
    new.sub_number := null;
  end if;
  return new;
end;
$$;
revoke all on function public.it_tickets_number() from public, anon, authenticated;

-- 4. Move a ticket to BUG (as 0045, number from the counter)
create or replace function public.it_move_to_bug(p_ticket uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  t public.it_tickets;
  v_num int;
  v_key text;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'not allowed';
  end if;
  select * into t from public.it_tickets where id = p_ticket for update;
  if t.id is null or t.deleted_at is not null or t.parent_id is not null or t.series not in ('WICH', 'IT', 'AUF') then
    raise exception 'not allowed';
  end if;
  v_num := public.it_next_number('BUG');  -- never reuses a number (0055)
  update public.it_tickets
     set old_key = coalesce(old_key, key), series = 'BUG', number = v_num,
         assignee = coalesce(assignee, public.it_assignee()), updated_at = now()
   where id = t.id;
  update public.it_tickets
     set old_key = coalesce(old_key, key), series = 'BUG', number = v_num, updated_at = now()
   where parent_id = t.id;
  select key into v_key from public.it_tickets where id = t.id;
  insert into public.it_ticket_events (ticket_id, actor, kind, old_value, new_value)
  values (t.id, auth.uid(), 'moved', t.key, v_key);
  perform public.it_log('ticket_moved', t.id, auth.uid(), jsonb_build_object('from', t.key, 'to', v_key));
  return jsonb_build_object('id', t.id, 'key', v_key, 'old_key', t.key);
end;
$$;
revoke all on function public.it_move_to_bug(uuid) from public, anon;
grant execute on function public.it_move_to_bug(uuid) to authenticated, service_role;
