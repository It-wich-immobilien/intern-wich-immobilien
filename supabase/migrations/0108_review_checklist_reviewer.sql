-- 0108 (WICH-28, Caleb 16.12.): a review is never blocked by a missing checklist (it is a help).
-- If there is none, the reviewer may have Olivia (KI) make one and save it – only while there is no list yet;
-- changing an existing list stays with the person doing the work.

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
  if not (coalesce((v_rights ->> 'manage')::boolean, false)
          or (coalesce((v_rights ->> 'review')::boolean, false)
              and not exists (select 1 from public.it_ticket_checks c where c.ticket_id = p_ticket))) then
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
