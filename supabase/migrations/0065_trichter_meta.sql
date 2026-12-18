-- =====================================================================
-- intern-wich-immobilien – funnel "all sources / Meta only" with periods and goal planner, WICH-7.5
-- (Niclas + Caleb 04.12.2026)
--
--  Lead → appointment (role: Terminierung/Telefon) → appointment accepted (Akquise status "angenommen")
--  → mandate → sold → commission, with a percentage per step, for a chosen period (by the date the lead was
--  created in Akquise). Steps count cumulatively: a contact who reached a later step also counts for the earlier
--  ones (e.g. a mandate without a recorded appointment still counts as "appointment accepted"), so the funnel
--  never shows more than 100 %.
--
--  Which leads count as Meta (Caleb 04.12.2026):
--    * "sicher"   – every Akquise source starting with "Suchauftrag" (these are Meta campaigns)
--    * "abgleich" – "Dein kostenloses Erstgespräch" and "Eingehender Anruf" ONLY if the contact's e-mail
--                   fingerprint matches a VibeTrack lead that came via a Meta ad, or Akquise's own lead origin
--                   (acq_herkunft, since 12.10.2026) names Facebook/Instagram/Meta
--    * everything else (Tippgeber, Empfehlung, Kunde kam ins Büro, …) is not Meta
--
--  No names: the import (0061) holds none. Nothing here goes to Anton or any AI.
--  "Akquise" is the app's name; the acq_* tables keep their old technical names.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0064.
-- =====================================================================

-- the e-mail match runs once per contact: index so it does not scan all VibeTrack rows each time
create index if not exists vibetrack_conversions_email_meta on public.vibetrack_conversions (email_hash)
  where meta_campaign_id is not null;
create index if not exists acq_termine_kontakt on public.acq_termine (kontakt_id, status);
create index if not exists acq_objekte_kontakt on public.acq_objekte (kontakt_id);
create index if not exists meta_ads_daily_day on public.meta_ads_daily (day);

-- Meta class of one Akquise contact: 'sicher', 'abgleich' or null (not Meta / not provable)
create or replace function public.acq_meta_art(p_kontakt integer)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when c.quelle ilike 'Suchauftrag%' then 'sicher'
    when c.quelle in ('Dein kostenloses Erstgespräch', 'Eingehender Anruf') and (
           (c.email_hash is not null and exists (
              select 1 from public.vibetrack_conversions vt
               where vt.email_hash = c.email_hash and vt.meta_campaign_id is not null))
        or exists (
              select 1 from public.acq_herkunft h
               where h.kontakt_id = c.id
                 and concat_ws(' ', h.quelle, h.medium) ~* '(facebook|instagram|meta|\mfb\M|\mig\M)'))
      then 'abgleich'
  end
  from public.acq_kontakte c where c.id = p_kontakt
$$;
revoke all on function public.acq_meta_art(integer) from public, anon, authenticated;
grant execute on function public.acq_meta_art(integer) to service_role;

-- the funnel for a period; p_nur_meta = only Meta leads
create or replace function public.kennzahlen_trichter(p_von date, p_bis date, p_nur_meta boolean default false)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  with verk as (
    select o.kontakt_id, count(*) as verkauft, sum(s.provision_netto) as provision
      from public.acq_verkaeufe s join public.acq_objekte o on o.id = s.objekt_id
     group by o.kontakt_id
  ), basis as (
    select c.id, coalesce(c.quelle, '–') as quelle, c.rejection_type, c.angelegt_am,
           public.acq_meta_art(c.id) as meta_art,
           coalesce(v.verkauft, 0) as verkauft, coalesce(v.provision, 0) as provision,
           exists (select 1 from public.acq_termine t where t.kontakt_id = c.id) as hat_termin,
           exists (select 1 from public.acq_termine t where t.kontakt_id = c.id and t.status = 'angenommen') as hat_angenommen,
           c.pipeline_stage = 'auftrag' as hat_auftrag
      from public.acq_kontakte c
      left join verk v on v.kontakt_id = c.id
  ), k as (   -- cumulative: a later step implies the earlier ones
    select b.*,
           (b.verkauft > 0) as s_verkauft,
           (b.hat_auftrag or b.verkauft > 0) as s_auftrag,
           (b.hat_angenommen or b.hat_auftrag or b.verkauft > 0) as s_angenommen,
           (b.hat_termin or b.hat_angenommen or b.hat_auftrag or b.verkauft > 0) as s_termin
      from basis b
  ), sel as (
    select * from k
     where (k.angelegt_am at time zone 'Europe/Berlin')::date between p_von and p_bis
       and (not p_nur_meta or k.meta_art is not null)
  )
  select jsonb_build_object(
    'von', p_von, 'bis', p_bis, 'nur_meta', p_nur_meta,
    'schritte', (select jsonb_build_object(
        'leads', count(*),
        'termin', count(*) filter (where s_termin),
        'angenommen', count(*) filter (where s_angenommen),
        'auftrag', count(*) filter (where s_auftrag),
        'verkauft', coalesce(sum(verkauft), 0),
        'kontakte_verkauft', count(*) filter (where s_verkauft),
        'provision', coalesce(sum(provision), 0)) from sel),
    'meta_art', (select jsonb_build_object(
        'sicher', count(*) filter (where meta_art = 'sicher'),
        'abgleich', count(*) filter (where meta_art = 'abgleich')) from sel),
    'quellen', (select coalesce(jsonb_agg(x order by x.leads desc), '[]'::jsonb) from (
        select quelle,
               case when bool_or(meta_art = 'sicher') then 'sicher'
                    when bool_or(meta_art = 'abgleich') then 'abgleich' end as meta_art,
               count(*) as leads,
               count(*) filter (where s_termin) as termin,
               count(*) filter (where s_angenommen) as angenommen,
               count(*) filter (where s_auftrag) as auftrag,
               coalesce(sum(verkauft), 0) as verkauft,
               coalesce(sum(provision), 0) as provision
          from sel group by quelle) x),
    'absagen', (select coalesce(jsonb_agg(x order by x.anzahl desc), '[]'::jsonb) from (
        select rejection_type as grund, count(*) as anzahl
          from sel where rejection_type is not null and not s_auftrag
         group by rejection_type order by count(*) desc limit 8) x),
    -- Meta spend in the same period (OFI already removed in 0062)
    'ausgaben', (select coalesce(sum(spend), 0) from public.meta_ads_daily where day between p_von and p_bis),
    -- per quarter (whole history), always Meta only – shows whether a house sold via Meta gets cheaper
    'quartale', (select coalesce(jsonb_agg(x order by x.quartal), '[]'::jsonb) from (
        select q.quartal, q.leads, q.termin, q.angenommen, q.auftrag, q.verkauft, q.provision,
               coalesce((select sum(d.spend) from public.meta_ads_daily d
                          where date_trunc('quarter', d.day) = q.quartal), 0) as ausgaben
          from (select date_trunc('quarter', (angelegt_am at time zone 'Europe/Berlin'))::date as quartal,
                       count(*) as leads,
                       count(*) filter (where s_termin) as termin,
                       count(*) filter (where s_angenommen) as angenommen,
                       count(*) filter (where s_auftrag) as auftrag,
                       coalesce(sum(verkauft), 0) as verkauft,
                       coalesce(sum(provision), 0) as provision
                  from k where meta_art is not null and angelegt_am is not null
                 group by 1) q) x),
    'stand', (select max(stand) from public.acq_importe)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_trichter(date, date, boolean) from public, anon;
grant execute on function public.kennzahlen_trichter(date, date, boolean) to authenticated, service_role;
