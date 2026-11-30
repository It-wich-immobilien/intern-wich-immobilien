-- =====================================================================
-- 0037 – @-Erwähnungen in Ticket-Kommentaren
-- =====================================================================
-- Wer in einem Kommentar mit @Name erwähnt wird, bekommt eine Benachrichtigung (Glocke, Art "mention").
-- Keine E-Mail (E-Mails gibt es weiterhin nur für dringende neue Tickets).
-- Nur Personen, die das Ticket sehen dürfen, werden benachrichtigt – bei vertraulichen Tickets sonst nicht
-- (die Benachrichtigung würde das Ticket verraten). Die App zeigt dann einen Hinweis.
-- Wer erwähnt wird und ohnehin beteiligt ist, bekommt nur die Erwähnung, nicht zusätzlich "Neuer Kommentar".
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0036.
-- =====================================================================

-- 1. Neue Benachrichtigungsart
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention'));

-- 2. Kommentar mit Erwähnungen (ersetzt it_comment(uuid, text, uuid))
--    Rückgabe: {"mentioned": [ids], "not_visible": [ids]}
drop function if exists public.it_comment(uuid, text, uuid);
create or replace function public.it_comment(p_ticket uuid, p_body text, p_as uuid default null, p_mentions uuid[] default '{}')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_who  uuid := public.it_actor(p_as);
  v_ok   uuid[] := '{}';
  v_skip uuid[] := '{}';
  u      uuid;
begin
  if not public.can_view_ticket(p_ticket) or not public.ticket_visible_to(p_ticket, v_who) then
    raise exception 'not allowed';
  end if;
  insert into public.it_ticket_comments (ticket_id, author, acted_by, body)
  values (p_ticket, v_who, nullif(auth.uid(), v_who), trim(p_body));
  insert into public.it_ticket_events (ticket_id, actor, as_user, kind, new_value)
  values (p_ticket, auth.uid(), nullif(v_who, auth.uid()), 'comment', left(trim(p_body), 200));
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
  return jsonb_build_object('mentioned', to_jsonb(v_ok), 'not_visible', to_jsonb(v_skip));
end;
$$;
revoke all on function public.it_comment(uuid, text, uuid, uuid[]) from public, anon;
grant execute on function public.it_comment(uuid, text, uuid, uuid[]) to authenticated, service_role;
