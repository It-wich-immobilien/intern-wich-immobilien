-- 0107 (WICH-28): review checklist for every ticket – what to check, where, what should appear.
-- The person who does the work (rights "manage") writes it, by hand or with a proposal from Olivia (KI);
-- the reviewer ticks each point "passt" / "passt nicht". It is a help: "Freigeben" is not locked by it
-- (Niclas' rule F2 stays as it is). Saving a new list starts a new round (all ticks cleared).

create table if not exists public.it_ticket_checks (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.it_tickets (id) on delete cascade,
  pos         int not null,
  tun         text not null check (length(trim(tun)) between 1 and 500),     -- what to do
  wo          text not null default '' check (length(wo) <= 300),             -- where (page name and/or path)
  erscheint   text not null default '' check (length(erscheint) <= 500),      -- what should appear
  result      text check (result in ('ok', 'nicht_ok')),
  checked_by  uuid references public.profiles (id) on delete set null,
  checked_at  timestamptz,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists it_ticket_checks_idx on public.it_ticket_checks (ticket_id, pos);

alter table public.it_ticket_checks enable row level security;
drop policy if exists it_ticket_checks_mfa on public.it_ticket_checks;
create policy it_ticket_checks_mfa on public.it_ticket_checks as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists it_ticket_checks_read on public.it_ticket_checks;
create policy it_ticket_checks_read on public.it_ticket_checks for select to authenticated
  using (public.ticket_visible_to(ticket_id, (select auth.uid())));
-- writing only through the functions below

-- save the whole list (replaces the old one → new round)
create or replace function public.ticket_checks_save(p_ticket uuid, p_items jsonb, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  i int := 0;
  x jsonb;
begin
  if not coalesce((public.ticket_rights(p_ticket, v_who) ->> 'manage')::boolean, false) then
    raise exception 'not allowed';
  end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 10 then
    raise exception 'missing fields';
  end if;
  delete from public.it_ticket_checks where ticket_id = p_ticket;
  for x in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    continue when coalesce(trim(x ->> 'tun'), '') = '';
    i := i + 1;
    insert into public.it_ticket_checks (ticket_id, pos, tun, wo, erscheint, created_by)
    values (p_ticket, i, left(trim(x ->> 'tun'), 500), left(trim(coalesce(x ->> 'wo', '')), 300),
            left(trim(coalesce(x ->> 'erscheint', '')), 500), v_who);
  end loop;
  update public.it_tickets set updated_at = now() where id = p_ticket;
end;
$$;

-- the reviewer ticks a point: 'ok', 'nicht_ok' or null (undo)
create or replace function public.ticket_check_set(p_check uuid, p_result text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  c public.it_ticket_checks;
begin
  select * into c from public.it_ticket_checks where id = p_check for update;
  if not found or not coalesce((public.ticket_rights(c.ticket_id, v_who) ->> 'review')::boolean, false) then
    raise exception 'not allowed';
  end if;
  if p_result is not null and p_result not in ('ok', 'nicht_ok') then
    raise exception 'invalid answer';
  end if;
  update public.it_ticket_checks
     set result = p_result, checked_by = case when p_result is null then null else v_who end,
         checked_at = case when p_result is null then null else now() end
   where id = c.id;
end;
$$;

revoke execute on function public.ticket_checks_save(uuid, jsonb, uuid) from public, anon;
revoke execute on function public.ticket_check_set(uuid, text, uuid) from public, anon;
grant execute on function public.ticket_checks_save(uuid, jsonb, uuid), public.ticket_check_set(uuid, text, uuid) to authenticated;
grant select on public.it_ticket_checks to authenticated;
