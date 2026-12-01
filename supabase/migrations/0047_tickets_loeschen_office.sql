-- =====================================================================
-- intern-wich-immobilien – Tickets löschen für alle, die bearbeiten dürfen; Papierkorb 30 Tage;
-- Word, Excel, PowerPoint als Ticket-Anhang (Entscheidung Caleb, 01.12.2026)
--
--  * Löschen: wer ein Ticket bearbeiten darf (ticket_can_manage) oder Admin. Weiter „weich“ (0030):
--    das Ticket verschwindet aus allen Listen, Unteraufgaben gehen mit.
--  * Wiederherstellen: Admins (Admin → Papierkorb) und die Person, die gelöscht hat („Rückgängig“).
--  * Nach 30 Tagen endgültig weg – samt Kommentaren, Verlauf und Dateien. Das macht der geplante Job
--    (/api/cron, alle 5 Minuten): it_purge_files() nennt die Dateien, der Job löscht sie im Speicher,
--    dann löscht it_purge() die Tickets. Beides nur mit dem geheimen Schlüssel (service_role).
--  * Anhänge: zusätzlich .docx, .doc, .xlsx, .xls, .pptx; Grenze 25 MB statt 10 MB.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0046.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Löschen: auch wer bearbeiten darf
-- ---------------------------------------------------------------------
create or replace function public.it_delete(p_ticket uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
begin
  if not public.can_view_ticket(p_ticket)
     or not (public.has_role(v_me, 'admin') or public.ticket_can_manage(p_ticket, v_me)) then
    raise exception 'not allowed';
  end if;
  perform public.it_log('ticket_delete', p_ticket, v_me);
  update public.it_tickets set deleted_at = now(), deleted_by = v_me
   where (id = p_ticket or parent_id = p_ticket) and deleted_at is null;
  insert into public.it_ticket_events (ticket_id, actor, kind) values (p_ticket, v_me, 'deleted');
  -- offene Benachrichtigungen zum Ticket als gelesen markieren
  update public.notifications set read_at = coalesce(read_at, now())
   where ticket_id in (select id from public.it_tickets where id = p_ticket or parent_id = p_ticket);
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Wiederherstellen: Admins oder wer gelöscht hat (solange es noch im Papierkorb liegt)
-- ---------------------------------------------------------------------
create or replace function public.it_restore(p_ticket uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.it_actor(null);
  v_at timestamptz;
  v_by uuid;
begin
  select deleted_at, deleted_by into v_at, v_by from public.it_tickets where id = p_ticket;
  if v_at is null then
    return;
  end if;
  if not (public.has_role(v_me, 'admin') or v_by = v_me) then
    raise exception 'not allowed';
  end if;
  -- das Ticket und die Unteraufgaben, die mit ihm gelöscht wurden
  update public.it_tickets set deleted_at = null, deleted_by = null
   where id = p_ticket or (parent_id = p_ticket and deleted_at = v_at);
  insert into public.it_ticket_events (ticket_id, actor, kind) values (p_ticket, v_me, 'restored');
  perform public.it_log('ticket_restore', p_ticket, v_me);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Nach 30 Tagen endgültig löschen (nur geplanter Job)
-- ---------------------------------------------------------------------
-- Fällig: seit mehr als 30 Tagen gelöscht. Unteraufgaben zählen mit, wenn ihr Haupt-Ticket fällig ist.
create or replace function public.it_purge_due_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select t.id from public.it_tickets t
   where t.deleted_at < now() - interval '30 days'
      or (t.parent_id is not null and exists (
            select 1 from public.it_tickets p where p.id = t.parent_id and p.deleted_at < now() - interval '30 days'));
$$;

-- Die Dateien dieser Tickets (Pfade im Bucket ticket-files) – der Job löscht sie zuerst im Speicher
create or replace function public.it_purge_files()
returns setof text
language sql stable security definer set search_path = ''
as $$
  select f.path from public.it_ticket_files f
   where f.ticket_id in (select public.it_purge_due_ids())
   limit 1000;
$$;

-- Danach die Tickets selbst (Kommentare, Verlauf, Beteiligte, Datei-Zeilen gehen per Fremdschlüssel mit).
-- Nur Tickets, die keine Dateien mehr im Speicher haben – so bleibt keine Datei ohne Ticket zurück.
create or replace function public.it_purge()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids uuid[];
  v_n int := 0;
  v_k int;
begin
  select coalesce(array_agg(d.tid), '{}') into v_ids
    from public.it_purge_due_ids() as d(tid)
   where not exists (
     select 1 from public.it_ticket_files f
       join storage.objects o on o.bucket_id = 'ticket-files' and o.name = f.path
      where f.ticket_id = d.tid);
  if cardinality(v_ids) = 0 then
    return 0;
  end if;
  -- Unteraufgaben zuerst (parent_id ist "on delete restrict")
  delete from public.it_tickets where id = any(v_ids) and parent_id is not null;
  get diagnostics v_k = row_count;
  v_n := v_n + v_k;
  delete from public.it_tickets t
   where t.id = any(v_ids) and t.parent_id is null
     and not exists (select 1 from public.it_tickets c where c.parent_id = t.id);
  get diagnostics v_k = row_count;
  v_n := v_n + v_k;
  if v_n > 0 then
    insert into public.audit_log (actor, action, entity, entity_id, new_data)
    values (null, 'ticket_purge', 'it_tickets', null, jsonb_build_object('count', v_n));
  end if;
  return v_n;
end;
$$;

revoke all on function public.it_purge_due_ids() from public, anon, authenticated;
revoke all on function public.it_purge_files() from public, anon, authenticated;
revoke all on function public.it_purge() from public, anon, authenticated;
grant execute on function public.it_purge_due_ids() to service_role;
grant execute on function public.it_purge_files() to service_role;
grant execute on function public.it_purge() to service_role;
grant execute on function public.it_delete(uuid) to authenticated, service_role;
grant execute on function public.it_restore(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 4. Anhänge: Word, Excel, PowerPoint; 25 MB
-- ---------------------------------------------------------------------
update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = array[
         'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation']
 where id = 'ticket-files';

create or replace function public.ticket_file_name_ok(p_name text)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|jpeg|webp|gif|pdf|docx|doc|xlsx|xls|pptx)$';
$$;
grant execute on function public.ticket_file_name_ok(text) to anon, authenticated, service_role;
