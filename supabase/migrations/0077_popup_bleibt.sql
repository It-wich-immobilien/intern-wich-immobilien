-- =====================================================================
-- intern-wich-immobilien – pop-up notifications stay until closed, WICH-16 (Caleb 08.12.2026)
--
--  Before: a pop-up vanished after 20 seconds, came back every 15 seconds (the "since" time lost its microseconds,
--  so the same notification counted as new again) and the X did not stop it.
--  Now: a pop-up stays – also after reloading the page, also on another device – until it is closed (X) or opened.
--  Closed = never again (popup_closed_at). Opened = read (read_at), also never again.
--  Only notifications of the last 3 days pop up, so old unread ones do not flood the screen.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0076.
-- =====================================================================

alter table public.notifications add column if not exists popup_closed_at timestamptz;
create index if not exists notifications_popup_idx on public.notifications (user_id, created_at desc)
  where read_at is null and popup_closed_at is null;

-- close one pop-up for good (own notifications only, logged in with authenticator code)
create or replace function public.notifications_popup_close(p_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.notifications set popup_closed_at = now()
   where id = p_id and user_id = auth.uid() and popup_closed_at is null and (auth.jwt() ->> 'aal') = 'aal2';
$$;
revoke all on function public.notifications_popup_close(uuid) from public, anon;
grant execute on function public.notifications_popup_close(uuid) to authenticated;
