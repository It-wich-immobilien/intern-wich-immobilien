-- =====================================================================
-- intern-wich-immobilien – Kommentare löschen; Tickets löschen wieder nur Admins (Caleb, 02.12.2026)
--
--  Gewünscht war das Löschen von KOMMENTAREN; 0047 hat versehentlich das Löschen von TICKETS für alle
--  Bearbeiter geöffnet. Jetzt:
--  * Tickets löschen: wieder nur Admins (wie 0030). Papierkorb 30 Tage und Office-Anhänge aus 0047 bleiben.
--  * Kommentare löschen: wer das Ticket bearbeiten darf (ticket_can_manage) oder Admin.
--    Text und Dateien des Kommentars sind danach endgültig weg; an seiner Stelle steht
--    „Kommentar gelöscht“ mit wer und wann. Auch der Textauszug im Verlauf wird geleert.
--    it_comment_delete gibt die Pfade der Dateien zurück; die App löscht sie im Speicher.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0051.
-- =====================================================================

-- 1. Tickets löschen wieder nur Admins
create or replace function public.it_delete(p_ticket uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
begin
  if not public.can_view_ticket(p_ticket) or not public.has_role(v_me, 'admin') then
    raise exception 'not allowed';
  end if;
  perform public.it_log('ticket_delete', p_ticket, v_me);
  update public.it_tickets set deleted_at = now(), deleted_by = v_me
   where (id = p_ticket or parent_id = p_ticket) and deleted_at is null;
  insert into public.it_ticket_events (ticket_id, actor, kind) values (p_ticket, v_me, 'deleted');
  update public.notifications set read_at = coalesce(read_at, now())
   where ticket_id in (select id from public.it_tickets where id = p_ticket or parent_id = p_ticket);
end;
$$;

-- 2. Kommentare: gelöscht von / am
alter table public.it_ticket_comments add column if not exists deleted_at timestamptz;
alter table public.it_ticket_comments add column if not exists deleted_by uuid references public.profiles (id) on delete set null;

alter table public.it_ticket_events drop constraint if exists it_ticket_events_kind_check;
alter table public.it_ticket_events add constraint it_ticket_events_kind_check check (kind in (
  'created', 'status', 'priority', 'title', 'description', 'comment', 'file', 'assignee', 'due',
  'participant_added', 'participant_removed', 'subticket', 'reviewer', 'confidential',
  'deleted', 'restored', 'converted', 'solution', 'moved',
  'route_step', 'route_version', 'route_check', 'route_change', 'route_message', 'route_answer', 'route_approver',
  'comment_deleted'));

-- 3. Kommentar löschen
create or replace function public.it_comment_delete(p_comment uuid, p_as uuid default null)
returns text[]
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  c public.it_ticket_comments;
  v_paths text[];
begin
  select * into c from public.it_ticket_comments where id = p_comment for update;
  if c.id is null or c.deleted_at is not null then
    raise exception 'not allowed';
  end if;
  if not public.can_view_ticket(c.ticket_id)
     or not (public.has_role(v_who, 'admin') or public.ticket_can_manage(c.ticket_id, v_who)) then
    raise exception 'not allowed';
  end if;

  -- Textauszug im Verlauf leeren (der Eintrag „Kommentar“ entsteht im selben Moment wie der Kommentar)
  update public.it_ticket_events
     set new_value = null
   where ticket_id = c.ticket_id and kind = 'comment'
     and at between c.created_at - interval '5 seconds' and c.created_at + interval '5 seconds'
     and new_value is not distinct from left(c.body, 200);

  -- Dateien des Kommentars: Pfade merken (die App löscht sie im Speicher), Einträge entfernen
  select coalesce(array_agg(path), '{}') into v_paths from public.it_ticket_files where comment_id = p_comment;
  delete from public.it_ticket_files where comment_id = p_comment;

  update public.it_ticket_comments
     set body = '', deleted_at = now(), deleted_by = v_who
   where id = p_comment;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind)
  values (c.ticket_id, auth.uid(), nullif(v_who, auth.uid()), 'comment_deleted');
  perform public.it_log('ticket_comment_delete', c.ticket_id, v_who);
  return v_paths;
end;
$$;
revoke all on function public.it_comment_delete(uuid, uuid) from public, anon;
grant execute on function public.it_comment_delete(uuid, uuid) to authenticated, service_role;
