-- 0110 (WICH-28, Caleb 18.12.2026): the review checklist decides the review.
--   • Each point gets a comment. "Passt nicht" only with a comment, "Passt" with one if you like.
--   • A ticket in "Zur Prüfung" with a checklist becomes "Erledigt" only when every point is "Passt".
--     Without a checklist nothing changes (old tickets do not get stuck).
--   • Once the ticket is "Erledigt" the list cannot be changed any more.
--   • Back in "Zur Prüfung" after a send-back: the "Passt nicht" points are open again, the "Passt" points stay.
-- This replaces the 0107 note "a help, Freigeben is not locked" (Caleb decides, 18.12.).

alter table public.it_ticket_checks add column if not exists note text check (note is null or length(note) <= 500);

-- the reviewer marks a point: 'ok' (comment optional), 'nicht_ok' (comment required) or null (undo)
drop function if exists public.ticket_check_set(uuid, text, uuid);
create or replace function public.ticket_check_set(p_check uuid, p_result text, p_note text default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  v_note text := nullif(left(trim(coalesce(p_note, '')), 500), '');
  c public.it_ticket_checks;
begin
  select * into c from public.it_ticket_checks where id = p_check for update;
  if not found or not coalesce((public.ticket_rights(c.ticket_id, v_who) ->> 'review')::boolean, false) then
    raise exception 'not allowed';
  end if;
  if p_result is not null and p_result not in ('ok', 'nicht_ok') then
    raise exception 'invalid answer';
  end if;
  if p_result = 'nicht_ok' and v_note is null then
    raise exception 'comment required';
  end if;
  update public.it_ticket_checks
     set result = p_result,
         note = case when p_result is null then null else v_note end,
         checked_by = case when p_result is null then null else v_who end,
         checked_at = case when p_result is null then null else now() end
   where id = c.id;
end;
$$;
revoke execute on function public.ticket_check_set(uuid, text, text, uuid) from public, anon;
grant execute on function public.ticket_check_set(uuid, text, text, uuid) to authenticated;

-- no changes to the list once the ticket is done (also not for admins)
create or replace function public.ticket_checks_locked()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ticket uuid := coalesce(new.ticket_id, old.ticket_id);
begin
  if exists (select 1 from public.it_tickets t where t.id = v_ticket and t.status = 'erledigt') then
    raise exception 'checklist locked';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists it_ticket_checks_locked on public.it_ticket_checks;
create trigger it_ticket_checks_locked before insert or update or delete on public.it_ticket_checks
  for each row execute function public.ticket_checks_locked();

-- "Abnehmen" only when every point is "Passt"; back to review → the "Passt nicht" points are open again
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
    if new.status = 'pruefung' and old.status <> 'erledigt' then
      update public.it_ticket_checks
         set result = null, note = null, checked_by = null, checked_at = null
       where ticket_id = new.id and result = 'nicht_ok';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists it_tickets_checks_gate on public.it_tickets;
create trigger it_tickets_checks_gate before update of status on public.it_tickets
  for each row execute function public.ticket_checks_gate();
