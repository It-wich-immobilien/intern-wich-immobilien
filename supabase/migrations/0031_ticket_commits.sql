-- 0031 – Commits am Ticket (GitHub)
-- GitHub meldet jeden Push an /api/github. Steht in der Commit-Nachricht eine Ticketnummer
-- (z. B. „WICH-3.6: …“, „IT-12“, „AUF-4“), wird der Commit am Ticket angezeigt.
-- Nur Anzeige: der Status des Tickets ändert sich dadurch nicht.
-- Schreiben nur über den Server (service_role); lesen darf, wer das Ticket sehen darf (mit MFA).

create table if not exists public.it_ticket_commits (
  id           uuid primary key default gen_random_uuid(),
  ticket_id    uuid not null references public.it_tickets (id) on delete cascade,
  sha          text not null check (sha ~ '^[0-9a-f]{7,40}$'),
  message      text not null check (char_length(message) <= 2000),
  author       text,
  url          text check (url is null or url like 'https://github.com/%'),
  repo         text,
  branch       text,
  committed_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (ticket_id, sha)
);
create index if not exists it_ticket_commits_ticket_idx on public.it_ticket_commits (ticket_id, committed_at desc);

alter table public.it_ticket_commits enable row level security;
drop policy if exists it_ticket_commits_read on public.it_ticket_commits;
create policy it_ticket_commits_read on public.it_ticket_commits for select to authenticated
  using (public.can_view_ticket(ticket_id));
drop policy if exists it_ticket_commits_mfa on public.it_ticket_commits;
create policy it_ticket_commits_mfa on public.it_ticket_commits as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'aal') = 'aal2');

revoke all on public.it_ticket_commits from anon, authenticated;
grant select on public.it_ticket_commits to authenticated;
grant all on public.it_ticket_commits to service_role;
