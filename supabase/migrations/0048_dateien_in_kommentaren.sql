-- =====================================================================
-- intern-wich-immobilien – Dateien gehören zum Kommentar (Wunsch Caleb, 01.12.2026)
--
--  Bisher landeten Dateien, die man mit einem Kommentar anhängt, oben bei den Anhängen des Tickets.
--  Jetzt merkt sich jede Datei ihren Kommentar (comment_id) und erscheint direkt in diesem Kommentar.
--  Ein Kommentar darf auch nur aus Dateien bestehen (ohne Text).
--  Dateien ohne Kommentar (beim Anlegen oder über „Datei anhängen“) bleiben oben bei den Anhängen.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0047.
-- =====================================================================

-- 1. Datei → Kommentar; Kommentar ohne Text erlaubt (nur mit Dateien, prüft it_comment)
alter table public.it_ticket_files
  add column if not exists comment_id uuid references public.it_ticket_comments (id) on delete set null;
create index if not exists it_ticket_files_comment_idx on public.it_ticket_files (comment_id) where comment_id is not null;

alter table public.it_ticket_comments drop constraint if exists it_ticket_comments_body_check;
alter table public.it_ticket_comments add constraint it_ticket_comments_body_check check (length(body) <= 10000);

-- 2. Kommentar schreiben: neu p_files (true = es kommen Dateien, Text darf leer sein); gibt die Kommentar-ID zurück
drop function if exists public.it_comment(uuid, text, uuid, uuid[]);
create or replace function public.it_comment(p_ticket uuid, p_body text, p_as uuid default null, p_mentions uuid[] default '{}', p_files boolean default false)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who  uuid := public.it_actor(p_as);
  v_body text := trim(coalesce(p_body, ''));
  v_id   uuid;
  v_ok   uuid[] := '{}';
  v_skip uuid[] := '{}';
  u      uuid;
begin
  if not public.can_view_ticket(p_ticket) or not public.ticket_visible_to(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  if v_body = '' and not coalesce(p_files, false) then
    raise exception 'missing fields';
  end if;
  insert into public.it_ticket_comments (ticket_id, author, acted_by, body)
  values (p_ticket, v_who, nullif(auth.uid(), v_who), v_body)
  returning id into v_id;
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'comment', left(v_body, 200));
  update public.it_tickets set updated_at = now() where id = p_ticket;

  -- Erwähnte prüfen: aktiv und darf das Ticket sehen (höchstens 20 pro Kommentar)
  foreach u in array coalesce(p_mentions[1:20], '{}') loop
    continue when u is null or u = v_who or u = any (v_ok) or u = any (v_skip);
    if public.ticket_visible_to(p_ticket, u) then
      v_ok := v_ok || u;
    else
      v_skip := v_skip || u;
    end if;
  end loop;

  -- Beteiligte: "Neuer Kommentar" – außer an Erwähnte (die bekommen die Erwähnung)
  perform public.notify_ticket(
    array(select x from unnest(array_remove(public.ticket_people(p_ticket), v_who)) x where x <> all (v_ok)),
    'ticket_comment', p_ticket, auth.uid());
  if cardinality(v_ok) > 0 then
    perform public.notify_ticket(v_ok, 'mention', p_ticket, auth.uid());
  end if;

  perform public.it_log('ticket_comment', p_ticket, v_who,
    case when cardinality(v_ok) > 0 then jsonb_build_object('mentioned', cardinality(v_ok)) end);
  return jsonb_build_object('id', v_id, 'mentioned', to_jsonb(v_ok), 'not_visible', to_jsonb(v_skip));
end;
$$;
revoke all on function public.it_comment(uuid, text, uuid, uuid[], boolean) from public, anon;
grant execute on function public.it_comment(uuid, text, uuid, uuid[], boolean) to authenticated, service_role;

-- 3. Datei registrieren: neu p_comment – nur der eigene Kommentar dieses Tickets, höchstens 15 Minuten alt
drop function if exists public.it_add_file(uuid, text, text, text, int, uuid);
create or replace function public.it_add_file(p_ticket uuid, p_path text, p_name text, p_mime text, p_size int, p_as uuid default null, p_comment uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  if not public.can_view_ticket(p_ticket) or not public.ticket_visible_to(p_ticket, v_who)
     or split_part(p_path, '/', 1) <> p_ticket::text or not public.ticket_file_name_ok(p_path)
     or not exists (select 1 from storage.objects o where o.bucket_id = 'ticket-files' and o.name = p_path) then
    raise exception 'not allowed';
  end if;
  if p_comment is not null and not exists (
       select 1 from public.it_ticket_comments c
        where c.id = p_comment and c.ticket_id = p_ticket and c.author = v_who
          and c.created_at > now() - interval '15 minutes') then
    raise exception 'not allowed';
  end if;
  insert into public.it_ticket_files (ticket_id, path, name, mime, size, uploaded_by, acted_by, comment_id)
  values (p_ticket, p_path, left(coalesce(nullif(trim(p_name), ''), 'Datei'), 200), p_mime, p_size, v_who, nullif(auth.uid(), v_who), p_comment);
  -- Dateien im Kommentar stehen schon dort – kein eigener Eintrag im Verlauf
  if p_comment is null then
    insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
    values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'file', left(p_name, 200));
  end if;
end;
$$;
revoke all on function public.it_add_file(uuid, text, text, text, int, uuid, uuid) from public, anon;
grant execute on function public.it_add_file(uuid, text, text, text, int, uuid, uuid) to authenticated, service_role;
