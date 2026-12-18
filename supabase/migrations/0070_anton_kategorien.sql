-- =====================================================================
-- intern-wich-immobilien – Anton and the ad gallery by category, WICH-7.5 (Caleb 07.12.2026)
--
--  "We want to review all types of ads, but the most important are the seller leads."
--    * meta_kategorien_alle()                 every Meta campaign with its category (confirmed or suggested, 0069)
--                                             – for Anton's script (service role only)
--    * kennzahlen_anzeigen_kategorie(p_kat)   the ad gallery in the KPIs tab per category, each with the figures of
--                                             its own measure (admins). The default view stays "seller leads".
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0069.
-- =====================================================================

create or replace function public.meta_kategorien_alle()
returns table (campaign_id text, kategorie text, bestaetigt boolean)
language sql stable security definer set search_path = ''
as $$
  select n.campaign_id,
         coalesce(k.kategorie, public.meta_kategorie_vorschlag(n.campaign_name)),
         k.kategorie is not null
    from (select distinct on (a.campaign_id) a.campaign_id, a.campaign_name
            from public.meta_ads a where a.campaign_id is not null order by a.campaign_id, a.updated_at desc) n
    left join public.meta_kampagnen_kategorie k on k.campaign_id = n.campaign_id;
$$;
revoke all on function public.meta_kategorien_alle() from public, anon, authenticated;
grant execute on function public.meta_kategorien_alle() to service_role;

-- ads of one category with spend in the last 90 days ('ohne' = campaigns without category);
-- lead categories: most seller leads first; all others: most spend first
create or replace function public.kennzahlen_anzeigen_kategorie(p_kat text, p_limit integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  select coalesce(jsonb_agg(to_jsonb(x) - 'rn' order by x.rn), '[]'::jsonb) into v_res
    from (select row_number() over (
                   order by case when p_kat in ('suchauftrag', 'erstgespraech') then a.verkaeufer_leads end desc nulls last,
                            case when p_kat = 'personal' then a.bewerbungen end desc nulls last,
                            a.ausgaben desc) as rn,
                 a.ad_id, a.ad_name, a.campaign_name, a.status, a.title, a.body, a.link_url, a.format, a.bilder_anzahl,
                 a.cta, a.bild_pfad, a.ausgaben, a.impressionen, a.link_klicks, a.klickrate_prozent, a.meta_leads,
                 a.verkaeufer_leads, a.kaeufer_leads, a.bewerbungen, a.kosten_je_verkaeufer_lead, a.letzter_tag
            from public.kennzahlen_anzeigen a
            left join public.meta_kategorien_alle() k on k.campaign_id = a.campaign_id
           where a.ausgaben > 0 and a.letzter_tag >= current_date - 90
             and coalesce(k.kategorie, 'ohne') = p_kat
           order by rn
           limit greatest(least(coalesce(p_limit, 30), 100), 1)) x;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_anzeigen_kategorie(text, integer) from public, anon;
grant execute on function public.kennzahlen_anzeigen_kategorie(text, integer) to authenticated, service_role;
