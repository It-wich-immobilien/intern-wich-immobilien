-- =====================================================================
-- intern-wich-immobilien – WICH-1.3 KI-Chat (Update 1)
--
--  * ai_search_context(): sucht die passenden Wiki-Seiten für eine Frage – mit den Rechten der
--    fragenden Person (SECURITY INVOKER) und OHNE vertrauliche Bereiche 🔒 (Entscheidung 18.11.:
--    vertrauliche Inhalte gehen nie an einen KI-Anbieter, auch nicht für Mitglieder).
--  * ai_usage: zählt NUR Fragen pro Person und Tag (Tageslimit, Kosten). Keine Gesprächsinhalte.
--    Einträge älter als 30 Tage werden automatisch gelöscht.
--  * Admins sehen nur Tagessummen für alle – keine Auswertung einzelner Personen.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0010.
-- =====================================================================

-- 1. Seiten für eine Frage finden (ODER-Suche: jede Seite, die eines der Wörter enthält; beste zuerst)
create or replace function public.ai_search_context(p_terms text, p_limit int default 6)
returns table (id uuid, path text, title text, content text, rank real)
language sql stable security invoker set search_path = ''
as $$
  with words as (
    select distinct lower(w) as w
      from regexp_split_to_table(coalesce(p_terms, ''), '[^[:alnum:]äöüÄÖÜß]+') w
     where length(w) >= 3
     limit 20
  ),
  q as (
    select to_tsquery('german', string_agg(quote_literal(w) || ':*', ' | ')) as german_q,
           to_tsquery('simple', string_agg(quote_literal(w) || ':*', ' | ')) as simple_q
      from words
  )
  select p.id, p.path, p.title, left(p.content_md, 8000) as content,
         (ts_rank_cd(p.search, q.german_q) + ts_rank_cd(to_tsvector('simple', p.title), q.simple_q) * 2)::real as rank
    from public.pages p, q
   where q.german_q is not null
     and p.status = 'published'
     and public.page_vault_root(p.id) is null                       -- nie vertrauliche Bereiche
     and (p.search @@ q.german_q or to_tsvector('simple', p.title || ' ' || p.content_md) @@ q.simple_q)
   order by rank desc
   limit least(greatest(coalesce(p_limit, 6), 1), 10);
$$;

revoke execute on function public.ai_search_context(text, int) from public, anon;
grant  execute on function public.ai_search_context(text, int) to authenticated;


-- 2. Tageszähler (nur Anzahl, kein Inhalt)
create table if not exists public.ai_usage (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  day        date not null default (now() at time zone 'Europe/Berlin')::date,
  questions  int not null default 0,
  tokens_in  int not null default 0,
  tokens_out int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;

drop policy if exists ai_usage_mfa on public.ai_usage;
create policy ai_usage_mfa on public.ai_usage as restrictive for all to authenticated
  using ((auth.jwt() ->> 'aal') = 'aal2') with check ((auth.jwt() ->> 'aal') = 'aal2');
drop policy if exists ai_usage_own on public.ai_usage;
create policy ai_usage_own on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));
-- Schreiben nur über die Funktionen unten

-- Eine Frage verbrauchen. Gibt die verbleibenden Fragen zurück, oder -1 wenn das Limit erreicht ist.
create or replace function public.ai_take_question(p_daily_limit int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Berlin')::date;
  v_used int;
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.ai_usage where day < v_day - 30;   -- Aufräumen

  insert into public.ai_usage (user_id, day, questions) values (auth.uid(), v_day, 0)
  on conflict (user_id, day) do nothing;
  select questions into v_used from public.ai_usage where user_id = auth.uid() and day = v_day for update;
  if v_used >= p_daily_limit then
    return -1;
  end if;
  update public.ai_usage set questions = questions + 1 where user_id = auth.uid() and day = v_day;
  return p_daily_limit - v_used - 1;
end;
$$;

-- Verbrauchte Tokens nachtragen (für die Kostenübersicht)
create or replace function public.ai_add_tokens(p_in int, p_out int)
returns void
language sql security definer set search_path = ''
as $$
  update public.ai_usage
     set tokens_in = tokens_in + greatest(coalesce(p_in, 0), 0),
         tokens_out = tokens_out + greatest(coalesce(p_out, 0), 0)
   where user_id = auth.uid() and day = (now() at time zone 'Europe/Berlin')::date
     and (auth.jwt() ->> 'aal') = 'aal2';
$$;

-- Admins: Summen pro Tag (alle Personen zusammen – keine Einzelauswertung)
create or replace function public.ai_usage_totals(p_days int default 30)
returns table (day date, people int, questions int, tokens_in bigint, tokens_out bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select u.day, count(distinct u.user_id)::int, sum(u.questions)::int, sum(u.tokens_in), sum(u.tokens_out)
      from public.ai_usage u
     where u.day >= (now() at time zone 'Europe/Berlin')::date - greatest(p_days, 1)
     group by u.day order by u.day desc;
end;
$$;

revoke execute on function public.ai_take_question(int) from public, anon;
revoke execute on function public.ai_add_tokens(int, int) from public, anon;
revoke execute on function public.ai_usage_totals(int) from public, anon;
grant  execute on function public.ai_take_question(int) to authenticated;
grant  execute on function public.ai_add_tokens(int, int) to authenticated;
grant  execute on function public.ai_usage_totals(int) to authenticated;
