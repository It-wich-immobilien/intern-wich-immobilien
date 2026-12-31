-- 0126 – WICH-26.2 Teil B, Baustein 5: „Fertig melden“ (F1, F5)
-- Baupaket: 2-regeln.md F1 („Ein Satz, was neu ist. Dazu Video, Bilder, Testsystem oder nichts davon. Runde zählt hoch.“),
-- F5 (es zählt der Tag des Fertigmeldens), Bildschirme 2-15 (IT fertig melden), 2-17 bis 2-19 (was die Geschäftsführung sieht).
-- Auftrag Schritt 2: „Ein Video vom Handy lässt sich hochladen und abspielen. Nenne die größte Datei, die geht.“
-- → Caleb 31.12.: 200 MB je Video (Supabase Pro). Hochgeladen wird vom Browser direkt in den Speicher (signierte Upload-Adresse),
--   nicht über den Server. Eigener privater Bucket „aufgaben-nachweis“; ansehen nur die beiden Seiten der Aufgabe.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('aufgaben-nachweis', 'aufgaben-nachweis', false, 209715200,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
              'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

alter table public.ticket_questions add column if not exists done_text text;     -- „Was ist neu?“
alter table public.ticket_questions add column if not exists show_kind text
  check (show_kind in ('bilder', 'video', 'testsystem', 'ohne'));               -- „Wie zeigst du es?“
alter table public.ticket_questions add column if not exists show_where text;    -- Testsystem: wo
alter table public.ticket_questions add column if not exists show_files text[];  -- Pfade im Bucket aufgaben-nachweis
alter table public.ticket_questions add column if not exists done_at timestamptz; -- F5: Tag des Fertigmeldens

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu', 'morgen_check',
  'frage_neu', 'frage_antwort', 'frage_rueckfrage', 'frage_info', 'frage_erinnerung', 'frage_rueckgaengig',
  'frage_zurueck', 'frage_nachtrag', 'frage_klappt', 'frage_ueberfaellig', 'frage_wichtig', 'frage_fertig'));

create or replace function public.question_notify(p_user uuid, p_kind text, p_q public.ticket_questions, p_actor uuid, p_body text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_title text;
begin
  if p_user is null or p_user = p_actor then
    return;
  end if;
  v_title := case p_kind
    when 'frage_neu' then case p_q.kind when 'bitte' then 'Bitte: ' when 'aufgabe' then 'Aufgabe: ' else 'Frage: ' end || p_q.title
    when 'frage_antwort' then 'Antwort: ' || p_q.title
    when 'frage_info' then 'Info: ' || p_q.title
    when 'frage_erinnerung' then 'Erinnerung: ' || p_q.title
    when 'frage_rueckgaengig' then 'Rückgängig machen: ' || p_q.title
    when 'frage_zurueck' then 'Zurückgenommen: ' || p_q.title
    when 'frage_nachtrag' then 'Nachtrag: ' || p_q.title
    when 'frage_klappt' then coalesce(nullif(p_body, ''), 'Klappt es morgen?') || ' ' || p_q.title
    when 'frage_ueberfaellig' then 'Der Tag ist vorbei: ' || p_q.title
    when 'frage_wichtig' then case when p_q.earlier_text is not null then 'Früher nötig: ' else 'Jetzt wichtig: ' end || p_q.title
    when 'frage_fertig' then p_q.title || ' ist fertig'
    else 'Rückfrage: ' || p_q.title
  end;
  insert into public.notifications (user_id, kind, ticket_id, title, actor)
  select p_user, p_kind, p_q.ticket_id, p_q.title, p_actor
    from public.profiles pr where pr.id = p_user and pr.is_active;
  insert into public.push_messages (user_id, ticket_id, question_id, title, body, url)
  values (p_user, p_q.ticket_id, p_q.id, left(v_title, 120),
          left(case when p_kind in ('frage_klappt', 'frage_wichtig') then coalesce(p_q.earlier_text, '')
                    when p_kind = 'frage_fertig' then coalesce(p_q.done_text, '')
                    else coalesce(p_body, '') end, 240),
          '/bei-mir?f=' || p_q.id);
end;
$$;

-- Wer darf hochladen: IT & KI, deren Aufgabe gerade läuft (für die signierte Upload-Adresse, App prüft vorher)
create or replace function public.task_can_report(p_id uuid, p_as uuid default null)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.ticket_questions q
                  where q.id = p_id and q.kind = 'aufgabe' and q.asked_to = public.it_actor(p_as)
                    and q.status in ('in_arbeit', 'ueberfaellig', 'neu_planen'));
$$;

-- 2-15 (F1): fertig melden
create or replace function public.task_done(p_id uuid, p_text text, p_kind text, p_where text default null,
                                            p_files text[] default null, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
  q public.ticket_questions;
  f text;
  v_files text[] := coalesce(p_files, '{}');
begin
  select * into q from public.ticket_questions where id = p_id for update;
  if q.id is null or q.kind <> 'aufgabe' or q.asked_to <> v_who or q.status not in ('in_arbeit', 'ueberfaellig', 'neu_planen') then
    raise exception 'not allowed';
  end if;
  if coalesce(trim(p_text), '') = '' then
    raise exception 'missing fields';
  end if;
  if p_kind not in ('bilder', 'video', 'testsystem', 'ohne')
     or (p_kind = 'bilder' and cardinality(v_files) not between 1 and 8)
     or (p_kind = 'video' and cardinality(v_files) <> 1)
     or (p_kind in ('testsystem', 'ohne') and cardinality(v_files) > 0)
     or (p_kind = 'testsystem' and coalesce(trim(p_where), '') = '') then
    raise exception 'missing fields';
  end if;
  foreach f in array v_files loop
    if f !~ ('^' || q.id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|heic|heif|mp4|mov|webm)$') then
      raise exception 'not allowed';
    end if;
  end loop;
  update public.ticket_questions
     set status = 'zur_freigabe', done_text = left(trim(p_text), 500), show_kind = p_kind,
         show_where = case when p_kind = 'testsystem' then left(trim(p_where), 300) end,
         show_files = case when cardinality(v_files) > 0 then v_files end,
         done_at = now(), round = round + 1, check_state = null, reply_by = null, plan = null, earlier_text = null,
         with_since = now(), updated_at = now()
   where id = q.id;
  insert into public.ticket_history (ticket_id, question_id, who, acted_by, what, new_value, reason)
  values (q.ticket_id, q.id, v_who, auth.uid(), 'fertig', p_kind, left(trim(p_text), 500));
  perform public.question_notify(q.asked_by, 'frage_fertig', (select x from public.ticket_questions x where x.id = q.id), v_who, '');
end;
$$;

revoke all on function public.task_can_report(uuid, uuid) from public, anon;
grant execute on function public.task_can_report(uuid, uuid) to authenticated;
revoke all on function public.task_done(uuid, text, text, text, text[], uuid) from public, anon;
grant execute on function public.task_done(uuid, text, text, text, text[], uuid) to authenticated;
