-- =====================================================================
-- intern-wich-immobilien – WICH-1.3 Update 3: Sprache (Diktat + Gespräch)
--
--  * Zählt pro Tag Sekunden Sprache (Spracherkennung) und Zeichen Sprachausgabe – für die Kosten.
--    Keine Aufnahmen, keine Inhalte: Audio wird nie gespeichert, nur die Dauer.
--  * Admin-Übersicht zeigt die Monatssummen (für alle zusammen, keine Einzelauswertung).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0013.
-- =====================================================================

alter table public.ai_usage
  add column if not exists audio_seconds int not null default 0,
  add column if not exists tts_chars int not null default 0;

create or replace function public.ai_add_voice(p_seconds int, p_chars int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.ai_usage (user_id, day, audio_seconds, tts_chars)
  values (auth.uid(), v_day, greatest(coalesce(p_seconds, 0), 0), greatest(coalesce(p_chars, 0), 0))
  on conflict (user_id, day) do update
     set audio_seconds = public.ai_usage.audio_seconds + excluded.audio_seconds,
         tts_chars = public.ai_usage.tts_chars + excluded.tts_chars;
end;
$$;
revoke execute on function public.ai_add_voice(int, int) from public, anon;
grant  execute on function public.ai_add_voice(int, int) to authenticated;

-- Übersicht: + Sprache
create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_month date := date_trunc('month', (now() at time zone 'Europe/Berlin'))::date;
begin
  perform public.require_admin_aal2();
  return jsonb_build_object(
    'users_active',    (select count(*) from public.profiles where is_active),
    'users_inactive',  (select count(*) from public.profiles where not is_active),
    'admins',          (select count(distinct r.user_id) from public.user_roles r join public.profiles p on p.id = r.user_id where r.role = 'admin' and p.is_active),
    'invites_open',    (select count(*) from public.allowed_emails a where not exists (select 1 from public.profiles p where p.email = a.email)),
    'logins_7d',       (select count(*) from auth.users u join public.profiles p on p.id = u.id where p.is_active and u.last_sign_in_at > now() - interval '7 days'),
    'pages',           (select count(*) from public.pages where status = 'published'),
    'vault_areas',     (select count(*) from public.pages where confidential),
    'requests_open',   (select count(*) from public.page_change_requests where status = 'pending'),
    'changes_7d',      (select count(*) from public.audit_log where at > now() - interval '7 days' and actor is not null),
    'ai_questions_month', (select coalesce(sum(questions), 0) from public.ai_usage where day >= v_month),
    'ai_tokens_in_month', (select coalesce(sum(tokens_in), 0) from public.ai_usage where day >= v_month),
    'ai_tokens_out_month',(select coalesce(sum(tokens_out), 0) from public.ai_usage where day >= v_month),
    'ai_people_month', (select count(distinct user_id) from public.ai_usage where day >= v_month),
    'ai_chats',        (select count(*) from public.ai_chats),
    'voice_minutes_month', (select round(coalesce(sum(audio_seconds), 0) / 60.0, 1) from public.ai_usage where day >= v_month),
    'tts_chars_month', (select coalesce(sum(tts_chars), 0) from public.ai_usage where day >= v_month)
  );
end;
$$;
