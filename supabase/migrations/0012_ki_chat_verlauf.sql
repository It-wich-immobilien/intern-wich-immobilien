-- =====================================================================
-- intern-wich-immobilien – WICH-1.3 Update 2: gespeicherte Chats
--
--  * ai_chats / ai_messages: jede Person hat beliebig viele Chats, jeder Chat behält sein Gespräch.
--  * NUR die Person selbst sieht ihre Chats – auch Admins nicht (Row Level Security).
--  * Chats, die 6 Monate nicht benutzt wurden, werden automatisch gelöscht (Entscheidung 18.11.).
--  * Kein Tageslimit mehr (Entscheidung 18.11.); Fragen/Tokens werden weiter gezählt (Kosten).
--    Schutz vor hohen Kosten: Monatslimit am OpenRouter-Schlüssel.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0011.
-- =====================================================================

create table if not exists public.ai_chats (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null default 'Neuer Chat' check (length(title) between 1 and 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ai_chats_user_idx on public.ai_chats (user_id, updated_at desc);

create table if not exists public.ai_messages (
  id          bigint generated always as identity primary key,
  chat_id     uuid not null references public.ai_chats (id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  content     text not null check (length(content) <= 40000),
  sources     jsonb,                     -- [{n, title, path}] für Antworten
  created_at  timestamptz not null default now()
);
create index if not exists ai_messages_chat_idx on public.ai_messages (chat_id, id);

alter table public.ai_chats enable row level security;
alter table public.ai_messages enable row level security;

-- Ohne Authenticator-Code nichts
drop policy if exists ai_chats_mfa on public.ai_chats;
create policy ai_chats_mfa on public.ai_chats as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists ai_messages_mfa on public.ai_messages;
create policy ai_messages_mfa on public.ai_messages as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');

-- Nur eigene Chats (lesen, anlegen, umbenennen, löschen) – kein Admin-Zugriff
drop policy if exists ai_chats_own on public.ai_chats;
create policy ai_chats_own on public.ai_chats for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists ai_messages_own on public.ai_messages;
create policy ai_messages_own on public.ai_messages for all to authenticated
  using (exists (select 1 from public.ai_chats c where c.id = chat_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.ai_chats c where c.id = chat_id and c.user_id = (select auth.uid())));

-- Neue Nachricht → Chat rückt in der Liste nach oben
create or replace function public.ai_messages_touch()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.ai_chats set updated_at = now() where id = new.chat_id;
  return null;
end;
$$;
drop trigger if exists ai_messages_touch on public.ai_messages;
create trigger ai_messages_touch after insert on public.ai_messages
  for each row execute function public.ai_messages_touch();

-- Frage zählen (ohne Limit) + Aufräumen: Zähler > 30 Tage, Chats > 6 Monate unbenutzt
create or replace function public.ai_count_question()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.ai_usage where day < v_day - 30;
  delete from public.ai_chats where updated_at < now() - interval '6 months';
  insert into public.ai_usage (user_id, day, questions) values (auth.uid(), v_day, 1)
  on conflict (user_id, day) do update set questions = public.ai_usage.questions + 1;
end;
$$;
revoke execute on function public.ai_count_question() from public, anon;
grant  execute on function public.ai_count_question() to authenticated;

-- Das alte Tageslimit wird nicht mehr benutzt
drop function if exists public.ai_take_question(int);
