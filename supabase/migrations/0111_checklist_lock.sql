-- 0111 (WICH-28, Caleb 18.12.2026): who may change the checklist, and when.
--   • The reviewer may change the list too (before only while there was none, 0108).
--   • When the ticket becomes "Erledigt", the list is locked for everyone (also admins) – and it stays locked,
--     also if the ticket is reopened to "In Arbeit", until the ticket is back in "Zur Prüfung".

alter table public.it_tickets add column if not exists checks_locked boolean not null default false;
update public.it_tickets set checks_locked = true where status = 'erledigt' and not checks_locked;

-- worker or reviewer; never while locked
create or replace function public.ticket_checks_save(p_ticket uuid, p_items jsonb, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_rights jsonb := public.ticket_rights(p_ticket, v_who);
  i int := 0;
  x jsonb;
begin
  if not (coalesce((v_rights ->> 'manage')::boolean, false) or coalesce((v_rights ->> 'review')::boolean, false)) then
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

-- the lock follows the flag, not the status
create or replace function public.ticket_checks_locked()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket uuid := coalesce(new.ticket_id, old.ticket_id);
begin
  if exists (select 1 from public.it_tickets t where t.id = v_ticket and t.checks_locked) then
    raise exception 'checklist locked';
  end if;
  return coalesce(new, old);
end;
$$;

-- "Erledigt" locks, back to "Zur Prüfung" unlocks; the rest as in 0110
create or replace function public.ticket_checks_gate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if old.status = 'pruefung' and new.status = 'erledigt'
       and exists (select 1 from public.it_ticket_checks c where c.ticket_id = new.id and c.result is distinct from 'ok') then
      raise exception 'checks open';
    end if;
    if new.status = 'erledigt' then
      new.checks_locked := true;
    elsif new.status = 'pruefung' then
      if not old.checks_locked then
        update public.it_ticket_checks
           set result = null, note = null, checked_by = null, checked_at = null
         where ticket_id = new.id and result = 'nicht_ok';
      end if;
      new.checks_locked := false;
    end if;
  end if;
  return new;
end;
$$;
