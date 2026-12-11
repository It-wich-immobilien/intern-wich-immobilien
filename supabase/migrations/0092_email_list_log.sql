-- =====================================================================
-- intern-wich-immobilien – email list: looks are logged too, WICH-24 (Caleb 11.12.2026)
--
--  The new page "E-Mails" reads the email activities live from onOffice (nothing is stored in our database,
--  like the property page since 0028). The list shows contact names = customer data, so opening it is logged
--  like every other look: area "emails", property "0" (the list covers many properties), detail = the onOffice
--  user number whose emails were shown. Opening one email goes through the property page and is logged there
--  as "maklerbuch_eintrag" (unchanged).
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0091.
-- =====================================================================

create or replace function public.log_onoffice_view(p_what text, p_estate text, p_detail text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'not allowed';
  end if;
  if p_what not in ('objekt', 'interessenten', 'maklerbuch', 'maklerbuch_eintrag', 'datei', 'aufgaben', 'termine', 'statistik', 'emails') then
    raise exception 'unknown area';
  end if;
  if p_estate !~ '^\d{1,10}$' or (p_detail is not null and p_detail !~ '^\d{1,12}$') then
    raise exception 'bad id';
  end if;
  if exists (
    select 1 from public.audit_log
     where action = 'onoffice_view' and actor = auth.uid() and entity_id = p_estate
       and details ->> 'what' = p_what and coalesce(details ->> 'detail', '') = coalesce(p_detail, '')
       and at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values (auth.uid(), 'onoffice_view', 'onoffice_estate', p_estate,
          jsonb_strip_nulls(jsonb_build_object('what', p_what, 'detail', p_detail)));
end;
$$;

revoke all on function public.log_onoffice_view(text, text, text) from public, anon;
grant execute on function public.log_onoffice_view(text, text, text) to authenticated;
