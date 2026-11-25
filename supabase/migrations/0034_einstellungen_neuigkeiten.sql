-- 0034 – Persönliche Einstellungen + Neuigkeiten
-- 1) user_prefs: Einstellungen pro Person, auf jedem Gerät gleich (zuerst: Aufgaben als Liste oder Board).
-- 2) Neuigkeiten: Admins schicken allen aktiven Personen eine Benachrichtigung (Glocke), z. B. „Neu in Wich Intern“,
--    mit Link auf eine Wiki-Seite. Keine E-Mail.

-- ---------- 1) Einstellungen ----------
create table if not exists public.user_prefs (
  user_id    uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  tasks_view text not null default 'liste' check (tasks_view in ('liste', 'board')),
  updated_at timestamptz not null default now()
);
alter table public.user_prefs enable row level security;
drop policy if exists user_prefs_own on public.user_prefs;
create policy user_prefs_own on public.user_prefs for all to authenticated
  using (user_id = auth.uid() and (select auth.jwt() ->> 'aal') = 'aal2')
  with check (user_id = auth.uid() and (select auth.jwt() ->> 'aal') = 'aal2');
grant select, insert, update on public.user_prefs to authenticated;

-- ---------- 2) Neuigkeiten ----------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news'));

-- Admin schickt eine Neuigkeit an alle aktiven Personen. p_path: Wiki-Seite (z. B. 'ueberblick/neuigkeiten'), optional.
-- Rückgabe: Anzahl Empfänger. Gleicher Titel innerhalb von 10 Minuten wird nicht doppelt verschickt.
create or replace function public.admin_send_news(p_title text, p_path text default null)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_page uuid;
  v_n    int;
begin
  if not public.is_admin() or (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'notAllowed';
  end if;
  if p_title is null or length(trim(p_title)) not between 3 and 200 then
    raise exception 'missingFields';
  end if;
  if exists (select 1 from public.notifications
              where kind = 'news' and title = trim(p_title) and created_at > now() - interval '10 minutes') then
    raise exception 'alreadySent';
  end if;
  if p_path is not null and length(trim(p_path)) > 0 then
    select id into v_page from public.pages where path = trim(both '/' from trim(p_path));
    if v_page is null then raise exception 'pageNotFound'; end if;
  end if;

  insert into public.notifications (user_id, kind, title, page_id, actor)
  select pr.id, 'news', trim(p_title), v_page, auth.uid()
    from public.profiles pr
   where pr.is_active;
  get diagnostics v_n = row_count;

  insert into public.audit_log (actor, action, entity, details)
  values (auth.uid(), 'news_sent', 'notification', jsonb_build_object('title', trim(p_title), 'path', p_path, 'recipients', v_n));
  return v_n;
end;
$$;
revoke all on function public.admin_send_news(text, text) from public, anon;
grant execute on function public.admin_send_news(text, text) to authenticated;
