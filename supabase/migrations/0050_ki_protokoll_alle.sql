-- =====================================================================
-- intern-wich-immobilien – Protokoll aller KI-Assistenten auf einer Seite (Wunsch Caleb, 02.12.2026)
--
--  ai_agent_actions_all(p_agent, p_days, p_limit): was die KI-Assistenten getan haben – Felix, Lena und das
--  KI-Team Marketing (Theo, Paula …) –, neueste zuerst. Nur Admins mit Authenticator (wie das Protokoll je
--  Assistent, 0039). Nur Taten, keine Gesprächsinhalte.
--  p_agent leer = alle; p_days = Zeitraum (1–365, Standard 30); p_limit höchstens 500.
--  Seite: /ki-team/protokoll.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0049.
-- =====================================================================

create or replace function public.ai_agent_actions_all(p_agent text default null, p_days int default 30, p_limit int default 300)
returns table (id uuid, agent text, kind text, person_name text, ticket_key text, ticket_title text, detail jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return query
    select a.id, a.agent, a.kind, coalesce(pr.full_name, pr.email), t.key, t.title, a.detail, a.created_at
      from public.ai_agent_actions a
      left join public.profiles pr on pr.id = a.person
      left join public.it_tickets t on t.id = a.ticket_id
     where (nullif(trim(p_agent), '') is null or a.agent = trim(p_agent))
       and a.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365))
     order by a.created_at desc
     limit least(greatest(coalesce(p_limit, 300), 1), 500);
end;
$$;
revoke all on function public.ai_agent_actions_all(text, int, int) from public, anon;
grant execute on function public.ai_agent_actions_all(text, int, int) to authenticated, service_role;
