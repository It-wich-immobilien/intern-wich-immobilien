-- =====================================================================
-- intern-wich-immobilien – ad pictures in the KPIs, WICH-7.5 (Caleb 04.12.2026)
--
--  Until now the ads list only showed the text. Now each ad also has the picture people saw, so admins
--  (and later Anton) see the ad the way it appears: picture + headline + text + button.
--
--  * meta_ads: format (bild | video | karussell | dynamisch), bilder_anzahl, cta (button type, e.g. LEARN_MORE),
--    bild_pfad (file in the storage bucket), bild_quelle (stable key of the picture, so it is downloaded only
--    once), bild_geladen_am.
--  * Storage bucket "meta-anzeigen": private, images only, 5 MB. Read: admins with authenticator code.
--    Written only by deploy/kennzahlen_meta.py (secret key). Ad pictures are our own advertising – no
--    customer data.
--  * kennzahlen_anzeigen and kennzahlen_get(): also return link_url, format, bilder_anzahl, cta, bild_pfad.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0062.
-- =====================================================================

alter table public.meta_ads add column if not exists format          text;
alter table public.meta_ads add column if not exists bilder_anzahl   integer;
alter table public.meta_ads add column if not exists cta             text;
alter table public.meta_ads add column if not exists bild_pfad       text;
alter table public.meta_ads add column if not exists bild_quelle     text;
alter table public.meta_ads add column if not exists bild_geladen_am timestamptz;

-- 1. bucket (private, 5 MB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meta-anzeigen', 'meta-anzeigen', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2. read: admins with authenticator code only; no insert/update/delete rule = only the server job (secret key)
drop policy if exists meta_anzeigen_read on storage.objects;
create policy meta_anzeigen_read on storage.objects for select to authenticated
  using (bucket_id = 'meta-anzeigen' and (auth.jwt() ->> 'aal') = 'aal2' and (select public.is_admin()));

-- 3. view per ad with the picture fields (same rights as after 0059)
create or replace view public.kennzahlen_anzeigen with (security_invoker = false) as
with ausgaben as (
  select d.ad_id, sum(d.spend) as ausgaben, sum(d.impressions) as impressionen, sum(d.link_clicks) as link_klicks,
         sum(d.leads) as meta_leads, min(d.day) as erster_tag, max(d.day) as letzter_tag
    from public.meta_ads_daily d group by 1
), leads as (
  select meta_ad_id as ad_id,
         count(*) filter (where gruppe = 'verkaeufer') as verkaeufer_leads,
         count(*) filter (where gruppe = 'kaeufer') as kaeufer_leads,
         count(*) filter (where gruppe = 'recruiting') as bewerbungen
    from public.kennzahlen_vt_ziele where meta_ad_id is not null group by 1
)
select a.ad_id, m.ad_name, m.campaign_id, m.campaign_name, m.status, m.title, m.body, m.link_url,
       a.erster_tag, a.letzter_tag, a.ausgaben, a.impressionen, a.link_klicks, a.meta_leads,
       round(100.0 * a.link_klicks / nullif(a.impressionen, 0), 2) as klickrate_prozent,
       coalesce(l.verkaeufer_leads, 0) as verkaeufer_leads, coalesce(l.kaeufer_leads, 0) as kaeufer_leads,
       coalesce(l.bewerbungen, 0) as bewerbungen,
       round(a.ausgaben / nullif(l.verkaeufer_leads, 0), 2) as kosten_je_verkaeufer_lead,
       round(a.ausgaben / nullif(l.kaeufer_leads, 0), 2) as kosten_je_kaeufer_lead,
       -- 0063: what the ad looks like (columns may only be added at the end of a view)
       m.format, m.bilder_anzahl, m.cta, m.bild_pfad
  from ausgaben a
  left join leads l on l.ad_id = a.ad_id
  left join public.meta_ads m on m.ad_id = a.ad_id;

-- 4. KPI function with the picture fields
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
        from (select row_number() over (order by verkaeufer_leads desc, ausgaben asc) as rn, ad_id, ad_name,
                     campaign_name, status, title, body, link_url, format, bilder_anzahl, cta, bild_pfad,
                     ausgaben, klickrate_prozent, verkaeufer_leads, kaeufer_leads, kosten_je_verkaeufer_lead, letzter_tag
                from public.kennzahlen_anzeigen
               where verkaeufer_leads > 0
               order by verkaeufer_leads desc, ausgaben asc
               limit 15) a),
    'acq_quellen', (
      select coalesce(jsonb_agg(to_jsonb(q) order by q.leads desc), '[]'::jsonb) from public.kennzahlen_acq_quellen q),
    'acq_kampagnen', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.provision desc, x.auftraege desc), '[]'::jsonb)
        from public.kennzahlen_acq_kampagnen x),
    'acq_abgleich', jsonb_build_object(
      'kontakte', (select count(*) from public.acq_kontakte),
      'mit_email', (select count(*) from public.acq_kontakte where email_hash is not null),
      'gefunden_in_vibetrack', (select count(*) from public.acq_kontakte c
                                 where c.email_hash is not null
                                   and exists (select 1 from public.vibetrack_conversions v where v.email_hash = c.email_hash)),
      'mit_meta_kampagne', (select count(*) from public.acq_kontakte c
                             where exists (select 1 from public.vibetrack_conversions v
                                            where v.email_hash = c.email_hash and v.meta_campaign_id is not null)),
      'vibetrack_mit_email', (select count(*) from public.vibetrack_conversions where email_hash is not null),
      'stand', (select max(stand) from public.acq_importe)),
    'stand', jsonb_build_object(
      'meta', (select max(day) from public.meta_ads_daily),
      'vibetrack', (select max(ts) from public.vibetrack_conversions))
  );
end;
$$;
revoke all on function public.kennzahlen_get(text) from public, anon;
grant execute on function public.kennzahlen_get(text) to authenticated, service_role;
