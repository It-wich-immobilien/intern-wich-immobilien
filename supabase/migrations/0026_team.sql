-- =====================================================================
-- intern-wich-immobilien – Team-Übersicht: wer hat welche Rolle (für alle sichtbar)
--
--  * Entscheidung Caleb (20.11.2026): Alle Mitarbeitenden sehen, wer welche Rolle hat.
--  * team_directory(): aktive Personen mit Name, E-Mail, Rollen (ohne „everyone“) und verknüpftem
--    onOffice-Benutzer. Testkonten sehen nur Admins.
--  * Rollen anderer werden NUR über diese Funktion gelesen – die Tabelle user_roles bleibt geschützt
--    (jede Person sieht dort nur die eigenen Rollen, Admins alle).
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0025.
-- =====================================================================

create or replace function public.team_directory()
returns table (id uuid, name text, email text, roles text[], onoffice_user text, is_test boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed';
  end if;
  return query
    select p.id,
           coalesce(p.full_name, p.email)::text,
           p.email::text,
           coalesce((select array_agg(r.role order by r.role) from public.user_roles r
                      where r.user_id = p.id and r.role <> 'everyone'), '{}'),
           (select coalesce(o.name, o.username) from public.onoffice_users o where o.id = p.onoffice_user_id),
           p.is_test
      from public.profiles p
     where p.is_active and (not p.is_test or public.is_admin())
     order by p.is_test, coalesce(p.full_name, p.email);
end;
$$;
revoke execute on function public.team_directory() from public, anon;
grant execute on function public.team_directory() to authenticated;
