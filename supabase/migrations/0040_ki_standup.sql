-- =====================================================================
-- 0040 – Daily Stand-up der KI-Agenten (WICH-6.7)
-- =====================================================================
-- Entscheidung Caleb, 27.11.2026: Auf der Seite „KI-Agenten“ berichtet jeder Agent wie in einem Stand-up:
-- was er seit dem letzten Stand-up getan hat, was offen ist, was als Nächstes ansteht.
--   - automatisch jeden Tag ab 9:00 (deutsche Zeit) – über /api/cron, das der Server alle 5 Minuten aufruft
--   - dazwischen per Button „Status abrufen“ (höchstens alle 2 Minuten)
--   - nur Admins mit Authenticator
-- Geschrieben wird nur vom Server (Secret Key) – nach der Prüfung „Admin + Authenticator“ bzw. vom Cron.
-- Inhalt: nur Zusammenfassungen aus dem Protokoll (ai_agent_actions) und Ticket-Status – keine Gesprächsinhalte.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0039.
-- =====================================================================

create table if not exists public.ai_standups (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('auto', 'manual')),
  day         date not null default ((now() at time zone 'Europe/Berlin')::date),
  lang        text not null default 'de' check (lang in ('de', 'en')),
  created_by  uuid references public.profiles(id) on delete set null,
  period_from timestamptz not null,
  period_to   timestamptz not null,
  reports     jsonb not null default '[]'::jsonb, -- [{agent, done, open, next}] – kurze Markdown-Listen
  tokens_in   int not null default 0,
  tokens_out  int not null default 0,
  created_at  timestamptz not null default now()
);
-- automatisch höchstens einmal pro Tag (auch wenn der Cron zweimal gleichzeitig läuft)
create unique index if not exists ai_standups_auto_day on public.ai_standups (day) where kind = 'auto';
create index if not exists ai_standups_created_idx on public.ai_standups (created_at desc);

alter table public.ai_standups enable row level security;
-- keine Richtlinien: lesen nur über ai_standup_latest(), schreiben nur der Server (service_role)
revoke all on public.ai_standups from anon, authenticated;
grant all on public.ai_standups to service_role;

-- Neuestes Stand-up (nur Admins mit Authenticator)
create or replace function public.ai_standup_latest()
returns table (id uuid, kind text, lang text, created_by_name text, period_from timestamptz, period_to timestamptz, reports jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select s.id, s.kind, s.lang, coalesce(pr.full_name, pr.email), s.period_from, s.period_to, s.reports, s.created_at
      from public.ai_standups s
      left join public.profiles pr on pr.id = s.created_by
     order by s.created_at desc
     limit 1;
end;
$$;
revoke all on function public.ai_standup_latest() from public, anon;
grant execute on function public.ai_standup_latest() to authenticated, service_role;
