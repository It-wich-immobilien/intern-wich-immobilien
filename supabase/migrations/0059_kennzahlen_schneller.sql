-- =====================================================================
-- intern-wich-immobilien – KPI page loads fast and safely (WICH-7.5, Caleb 04.12.2026)
--
--  * Problem: the page "Kennzahlen" showed "could not be loaded". The views of 0058 ran with the reader's rights
--    (security_invoker), so the admin check of the row security ran once PER ROW (~56,000 rows from Meta and
--    VibeTrack) – too slow for the time limit of logged-in users.
--  * Now: one function kennzahlen_get(p_sort) checks "admin?" ONCE and returns month, campaign and ad tables plus
--    the data state as one JSON answer. The views run with the owner's rights again and are no longer readable
--    directly by logged-in users – only through this function (admins) or the server jobs (service_role, Anton).
--  * The table policies of 0056/0057 ask "admin?" once per query instead of per row ((select …) is evaluated once).
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0058.
-- =====================================================================

-- 1. views: owner's rights, readable only via the function or by the server (service_role)
alter view public.kennzahlen_vt_ziele set (security_invoker = false);
alter view public.kennzahlen_monat set (security_invoker = false);
alter view public.kennzahlen_kampagnen set (security_invoker = false);
alter view public.kennzahlen_anzeigen set (security_invoker = false);
revoke all on public.kennzahlen_vt_ziele, public.kennzahlen_monat, public.kennzahlen_kampagnen, public.kennzahlen_anzeigen
  from anon, authenticated;
grant select on public.kennzahlen_vt_ziele, public.kennzahlen_monat, public.kennzahlen_kampagnen, public.kennzahlen_anzeigen
  to service_role;

-- 2. table policies: the admin check once per query
drop policy if exists meta_ads_admin_read on public.meta_ads;
create policy meta_ads_admin_read on public.meta_ads for select to authenticated using ((select public.is_admin()));
drop policy if exists meta_ads_daily_admin_read on public.meta_ads_daily;
create policy meta_ads_daily_admin_read on public.meta_ads_daily for select to authenticated using ((select public.is_admin()));
drop policy if exists vibetrack_triggers_admin_read on public.vibetrack_triggers;
create policy vibetrack_triggers_admin_read on public.vibetrack_triggers for select to authenticated using ((select public.is_admin()));
drop policy if exists vibetrack_conversions_admin_read on public.vibetrack_conversions;
create policy vibetrack_conversions_admin_read on public.vibetrack_conversions for select to authenticated using ((select public.is_admin()));

-- 3. everything the page needs in one call
--    p_sort: 'ausgaben' (highest spend), 'verkaeufer' (most seller leads), 'kosten' (cheapest seller lead)
create or replace function public.kennzahlen_get(p_sort text default 'ausgaben')
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_sort text := coalesce(nullif(p_sort, ''), 'ausgaben');
begin
  if not public.is_admin() then
    raise exception 'Kennzahlen sind nur für Admins.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'monat', (
      select coalesce(jsonb_agg(to_jsonb(m) order by m.monat desc), '[]'::jsonb)
        from (select * from public.kennzahlen_monat order by monat desc limit 13) m),
    'kampagnen', (
      select coalesce(jsonb_agg(to_jsonb(k) - 'rn' order by k.rn), '[]'::jsonb)
        from (select c.*, row_number() over (
                       order by case when v_sort = 'verkaeufer' then c.verkaeufer_leads end desc nulls last,
                                case when v_sort = 'kosten' then c.kosten_je_verkaeufer_lead end asc nulls last,
                                c.ausgaben desc) as rn
                from public.kennzahlen_kampagnen c
               where v_sort <> 'kosten' or c.verkaeufer_leads > 0
               order by rn
               limit 20) k),
    'anzeigen', (
      select coalesce(jsonb_agg(to_jsonb(a) - 'rn' order by a.rn), '[]'::jsonb)
        from (select row_number() over (order by verkaeufer_leads desc, ausgaben asc) as rn, ad_id, ad_name, campaign_name, status, title, body, ausgaben, klickrate_prozent,
                     verkaeufer_leads, kaeufer_leads, kosten_je_verkaeufer_lead, letzter_tag
                from public.kennzahlen_anzeigen
               where verkaeufer_leads > 0
               order by verkaeufer_leads desc, ausgaben asc
               limit 15) a),
    'stand', jsonb_build_object(
      'meta', (select max(day) from public.meta_ads_daily),
      'vibetrack', (select max(ts) from public.vibetrack_conversions))
  );
end;
$$;
revoke all on function public.kennzahlen_get(text) from public, anon;
grant execute on function public.kennzahlen_get(text) to authenticated, service_role;
