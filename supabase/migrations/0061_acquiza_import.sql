-- =====================================================================
-- intern-wich-immobilien – Acquiza in Wich Intern: from lead to sale (WICH-7.5, Caleb 04.12.2026)
--
--  Acquiza (Niclas's acquisition app) knows what happens after a lead: appointment, mandate, sale, commission.
--  The server job deploy/acquiza_import.py fills these tables from an Acquiza export (later: directly from Turso).
--  NO personal data: no names, e-mails, phone numbers or street addresses. Kept are: source, stages, appointment
--  result and reason, property type, motive, timing, occupancy, postcode AREA (first 3 digits), sale price and
--  commission. The e-mail only becomes a fingerprint (SHA-256 with VIBETRACK_HASH_SALT, same as VibeTrack), so an
--  Acquiza contact can be matched with the VibeTrack lead and through it with the Meta ad.
--  Each import replaces the previous one (snapshot). Read: admins only, through kennzahlen_get.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0060.
-- =====================================================================

create table if not exists public.acq_kontakte (
  id                integer primary key,
  quelle            text,          -- Acquiza "source", e.g. "Dein kostenloses Erstgespräch", "Eingehender Anruf"
  pipeline_stage    text,          -- auftrag, reakquise, abgelehnt_termin …
  rejection_type    text,
  objektart         text,
  verkaufshorizont  text,
  plz3              text,          -- postcode area only (first 3 digits)
  email_hash        text,
  angelegt_am       timestamptz,
  stufe_seit        timestamptz
);
create index if not exists acq_kontakte_hash on public.acq_kontakte (email_hash);

create table if not exists public.acq_objekte (
  id               integer primary key,
  kontakt_id       integer,
  objektart        text,
  motivation       text,
  verkaufshorizont text,
  belegung         text,
  plz3             text,
  pipeline_stage   text,
  angelegt_am      timestamptz
);

create table if not exists public.acq_termine (
  id           integer primary key,
  kontakt_id   integer,
  objekt_id    integer,
  termin_am    timestamptz,
  status       text,             -- angenommen / abgelehnt / offen
  absagegrund  text,
  leadquelle   text
);

create table if not exists public.acq_verkaeufe (
  id              integer primary key,
  objekt_id       integer,       -- null if the sale is not linked to a property in Acquiza
  verkaufspreis   integer,
  provision_netto numeric(12, 2),
  notar_am        date
);

create table if not exists public.acq_herkunft (
  kontakt_id   integer primary key,
  quelle       text,
  medium       text,
  kampagne     text,
  anzeigengruppe text,
  anzeige      text,
  erfasst_am   timestamptz
);

create table if not exists public.acq_kampagne_quelle (
  kampagne_id  text primary key,  -- Meta campaign ID
  quelle       text
);

create table if not exists public.acq_importe (
  id          bigserial primary key,
  stand       timestamptz,        -- when the export was created
  art         text,               -- 'datei' or 'turso'
  anzahl      jsonb,
  importiert_am timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['acq_kontakte','acq_objekte','acq_termine','acq_verkaeufe','acq_herkunft','acq_kampagne_quelle','acq_importe'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_admin()))', t || '_admin_read', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage on sequence public.acq_importe_id_seq to service_role;

-- funnel per Acquiza source: leads → appointment → accepted → mandate → sold → commission
create or replace view public.kennzahlen_acq_quellen as
with k as (
  select c.id, c.quelle, c.pipeline_stage,
         exists (select 1 from public.acq_termine t where t.kontakt_id = c.id) as termin,
         exists (select 1 from public.acq_termine t where t.kontakt_id = c.id and t.status = 'angenommen') as angenommen
    from public.acq_kontakte c
), v as (
  select o.kontakt_id, count(*) as verkauft, sum(s.provision_netto) as provision
    from public.acq_verkaeufe s join public.acq_objekte o on o.id = s.objekt_id
   group by o.kontakt_id
)
select k.quelle,
       count(*) as leads,
       count(*) filter (where k.termin) as termine,
       count(*) filter (where k.angenommen) as termine_angenommen,
       count(*) filter (where k.pipeline_stage = 'auftrag') as auftraege,
       coalesce(sum(v.verkauft), 0) as verkauft,
       coalesce(sum(v.provision), 0) as provision
  from k left join v on v.kontakt_id = k.id
 group by k.quelle;

-- per Meta campaign: Acquiza contacts matched with a VibeTrack lead (same e-mail fingerprint) that came via that
-- campaign (last touch), what became of them, and the campaign's spend → ROI
create or replace view public.kennzahlen_acq_kampagnen as
with treffer as (   -- one campaign per Acquiza contact: the latest VibeTrack lead with a Meta campaign
  select distinct on (c.id) c.id as kontakt_id, vt.meta_campaign_id as campaign_id
    from public.acq_kontakte c
    join public.vibetrack_conversions vt on vt.email_hash = c.email_hash
   where c.email_hash is not null and vt.meta_campaign_id is not null
   order by c.id, vt.ts desc
), v as (
  select o.kontakt_id, count(*) as verkauft, sum(s.provision_netto) as provision
    from public.acq_verkaeufe s join public.acq_objekte o on o.id = s.objekt_id
   group by o.kontakt_id
), je as (
  select t.campaign_id,
         count(*) as kontakte,
         count(*) filter (where exists (select 1 from public.acq_termine x where x.kontakt_id = t.kontakt_id and x.status = 'angenommen')) as termine_angenommen,
         count(*) filter (where c.pipeline_stage = 'auftrag') as auftraege,
         coalesce(sum(v.verkauft), 0) as verkauft,
         coalesce(sum(v.provision), 0) as provision
    from treffer t join public.acq_kontakte c on c.id = t.kontakt_id
    left join v on v.kontakt_id = t.kontakt_id
   group by t.campaign_id
)
select je.*, k.campaign_name, k.ausgaben,
       round(k.ausgaben / nullif(je.auftraege, 0), 2) as kosten_je_auftrag,
       round(je.provision / nullif(k.ausgaben, 0), 2) as roi_faktor   -- commission per 1 € spend
  from je left join public.kennzahlen_kampagnen k on k.campaign_id = je.campaign_id;

revoke all on public.kennzahlen_acq_quellen, public.kennzahlen_acq_kampagnen from anon, authenticated;
grant select on public.kennzahlen_acq_quellen, public.kennzahlen_acq_kampagnen to service_role;

-- extend the KPI function (0059) with the Acquiza parts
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
                     campaign_name, status, title, body, ausgaben, klickrate_prozent,
                     verkaeufer_leads, kaeufer_leads, kosten_je_verkaeufer_lead, letzter_tag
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
