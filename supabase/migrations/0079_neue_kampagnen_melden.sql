-- =====================================================================
-- intern-wich-immobilien – new Meta campaigns ask to be assigned, WICH-7.8 (Caleb 08.12.2026)
--
--  "When a new ad is discovered later, it must ask us to assign it to a district."
--    * After every nightly Meta fetch, meta_neue_kampagnen_melden() looks for campaigns with spend in the last
--      30 days that have no confirmed district or category and were not reported yet. If there are any, every
--      admin gets ONE notification (pop-up, stays until closed): "Neue Meta-Kampagne … – bitte Landkreis und
--      Kategorie zuordnen", which opens the KPIs page at the districts.
--    * Campaigns that exist today are marked as reported (they are assigned in the meeting with Niclas),
--      so only really new ones notify.
--    * "Vorschläge aus den Zahlen": rule "kategorie" now means "category not confirmed", new rule "landkreis"
--      = "district not confirmed" – both stay until someone has saved them.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0078.
-- =====================================================================

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'request_new', 'request_approved', 'request_rejected', 'docsync_conflict',
  'ticket_new', 'ticket_status', 'ticket_comment', 'task_new', 'ticket_added', 'ticket_review', 'ticket_returned',
  'reviewer_removed', 'idea_new', 'idea_returned', 'idea_decided', 'note_reminder', 'news', 'mention',
  'route_approve', 'route_question', 'route_implement', 'route_knowledge',
  'kampagne_neu'));

create table if not exists public.meta_kampagnen_gemeldet (
  campaign_id  text primary key,
  am           timestamptz not null default now()
);
alter table public.meta_kampagnen_gemeldet enable row level security;
revoke all on table public.meta_kampagnen_gemeldet from anon, authenticated;
grant all on table public.meta_kampagnen_gemeldet to service_role;

-- today's campaigns count as reported (they are assigned together with Niclas)
insert into public.meta_kampagnen_gemeldet (campaign_id)
select distinct campaign_id from public.meta_ads where campaign_id is not null
on conflict do nothing;

create or replace function public.meta_neue_kampagnen_melden()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_neu    text[];
  v_namen  text[];
  v_title  text;
begin
  select array_agg(z.campaign_id order by z.ausgaben desc), array_agg(coalesce(nm.campaign_name, z.campaign_id) order by z.ausgaben desc)
    into v_neu, v_namen
    from (select d.campaign_id, sum(d.spend) as ausgaben from public.meta_ads_daily d
           where d.day >= current_date - 30 and d.campaign_id is not null group by 1 having sum(d.spend) > 0) z
    left join (select distinct on (campaign_id) campaign_id, campaign_name from public.meta_ads
                where campaign_id is not null order by campaign_id, updated_at desc) nm on nm.campaign_id = z.campaign_id
   where not exists (select 1 from public.meta_kampagnen_gemeldet g where g.campaign_id = z.campaign_id)
     and (not exists (select 1 from public.meta_kampagnen_kreis k where k.campaign_id = z.campaign_id)
          or not exists (select 1 from public.meta_kampagnen_kategorie k where k.campaign_id = z.campaign_id));
  if v_neu is null then
    return 0;
  end if;
  v_title := case when cardinality(v_neu) = 1
                  then 'Neue Meta-Kampagne „' || left(v_namen[1], 120) || '“ – bitte Landkreis und Kategorie zuordnen'
                  else cardinality(v_neu) || ' neue Meta-Kampagnen (' || left(array_to_string(v_namen[1:3], ', '), 150)
                       || case when cardinality(v_neu) > 3 then ', …' else '' end || ') – bitte Landkreis und Kategorie zuordnen' end;
  insert into public.notifications (user_id, kind, title)
  select a, 'kampagne_neu', v_title from unnest(public.active_admin_ids()) a;
  insert into public.meta_kampagnen_gemeldet (campaign_id) select unnest(v_neu) on conflict do nothing;
  return cardinality(v_neu);
end;
$$;
revoke all on function public.meta_neue_kampagnen_melden() from public, anon, authenticated;
grant execute on function public.meta_neue_kampagnen_melden() to service_role;

create or replace function public.kennzahlen_vorschlaege()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_jahr   date := date_trunc('year', current_date)::date;
  v_alle   jsonb;
  v_meta   jsonb;
  v_ziel   jsonb;
  v_out    jsonb := '[]'::jsonb;
  v_hidden int;
  r        record;
  s        jsonb;
  v_rate   numeric;
  v_ziel_n numeric;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  v_alle := public.kennzahlen_trichter(v_jahr, current_date, false);
  v_meta := public.kennzahlen_trichter(v_jahr, current_date, true);
  select jsonb_object_agg(key, wert) into v_ziel from public.kennzahlen_ziele;

  -- 1 funnel steps below target (this year, all sources)
  s := v_alle -> 'schritte';
  for r in select * from (values
      ('lead_termin', (s ->> 'leads')::numeric, (s ->> 'termin')::numeric),
      ('termin_auftrag', (s ->> 'termin')::numeric, (s ->> 'auftrag')::numeric),
      ('lead_auftrag', (s ->> 'leads')::numeric, (s ->> 'auftrag')::numeric)) x(schritt, von, nach) loop
    continue when coalesce(r.von, 0) < 20;
    v_rate := round(100 * r.nach / r.von, 1);
    v_ziel_n := (v_ziel ->> r.schritt)::numeric;
    if v_rate < v_ziel_n then
      v_out := v_out || jsonb_build_object('id', 'engpass:' || r.schritt, 'regel', 'engpass',
        'z', jsonb_build_object('schritt', r.schritt, 'ist', v_rate, 'ziel', v_ziel_n, 'von', r.von, 'nach', r.nach));
    end if;
  end loop;

  -- 2 Meta leads: lead → appointment below target
  s := v_meta -> 'schritte';
  if coalesce((s ->> 'leads')::numeric, 0) >= 20 then
    v_rate := round(100 * (s ->> 'termin')::numeric / (s ->> 'leads')::numeric, 1);
    if v_rate < (v_ziel ->> 'lead_termin')::numeric then
      v_out := v_out || jsonb_build_object('id', 'engpass_meta:lead_termin', 'regel', 'engpass_meta',
        'z', jsonb_build_object('ist', v_rate, 'ziel', (v_ziel ->> 'lead_termin')::numeric,
                                'leads', (s ->> 'leads')::int, 'termin', (s ->> 'termin')::int,
                                'ausgaben', round(coalesce((v_meta ->> 'ausgaben')::numeric, 0))));
    end if;
  end if;

  -- 3 weak Meta sources (≥ 20 leads this year) compared with the best Meta source
  for r in
    with q as (
      select x ->> 'quelle' as quelle, (x ->> 'leads')::int as leads, (x ->> 'termin')::int as termin,
             (x ->> 'auftrag')::int as auftrag, round(100.0 * (x ->> 'auftrag')::int / nullif((x ->> 'leads')::int, 0), 1) as rate
        from jsonb_array_elements(v_alle -> 'quellen') x
       where x ->> 'meta_art' = 'sicher' and (x ->> 'leads')::int >= 20
    ), best as (select * from q order by rate desc, leads desc limit 1)
    select q.*, b.quelle as b_quelle, b.leads as b_leads, b.auftrag as b_auftrag, b.rate as b_rate
      from q, best b
     where q.quelle <> b.quelle and q.rate < (v_ziel ->> 'lead_auftrag')::numeric
     order by q.leads desc limit 2 loop
    v_out := v_out || jsonb_build_object('id', 'quelle:' || r.quelle, 'regel', 'quelle_schwach',
      'z', jsonb_build_object('quelle', r.quelle, 'leads', r.leads, 'termin', r.termin, 'auftrag', r.auftrag, 'rate', r.rate,
                              'ziel', (v_ziel ->> 'lead_auftrag')::numeric,
                              'b_quelle', r.b_quelle, 'b_leads', r.b_leads, 'b_auftrag', r.b_auftrag, 'b_rate', r.b_rate));
  end loop;

  -- 4 expensive running seller-lead ads (one suggestion: the one with the most spend, plus how many more)
  for r in
    with kat as (select campaign_id, kategorie from public.meta_kategorien_alle()),
    laufend as (select distinct ad_id from public.meta_ads_daily where day >= current_date - 30 and spend > 0),
    a as (
      select x.ad_id, coalesce(x.title, x.ad_name, x.ad_id) as titel, x.campaign_name, k.kategorie,
             x.ausgaben, x.verkaeufer_leads
        from public.kennzahlen_anzeigen x
        join kat k on k.campaign_id = x.campaign_id
       where k.kategorie in ('suchauftrag', 'erstgespraech') and x.ausgaben > 0 and x.letzter_tag >= current_date - 90
    ), avg as (
      select kategorie, sum(ausgaben) / nullif(sum(verkaeufer_leads), 0) as kpl from a group by kategorie
    ), teuer as (
      select a.*, round(avg.kpl, 2) as avg_kpl,
             round(a.ausgaben / nullif(a.verkaeufer_leads, 0), 2) as kpl
        from a join avg using (kategorie)
       where a.ad_id in (select ad_id from laufend) and avg.kpl is not null
         and ((a.verkaeufer_leads > 0 and a.ausgaben / a.verkaeufer_leads > 2 * avg.kpl)
              or (a.verkaeufer_leads = 0 and a.ausgaben >= 2 * avg.kpl))
    )
    select t.*, (select count(*) from teuer) - 1 as weitere from teuer t order by t.ausgaben desc limit 1 loop
    v_out := v_out || jsonb_build_object('id', 'anzeige:' || r.ad_id, 'regel', 'anzeige_teuer',
      'z', jsonb_build_object('titel', r.titel, 'kampagne', r.campaign_name, 'kategorie', r.kategorie,
                              'ausgaben', round(r.ausgaben), 'leads', r.verkaeufer_leads, 'kpl', r.kpl,
                              'avg_kpl', r.avg_kpl, 'weitere', r.weitere));
  end loop;

  -- 5 house-ad campaigns above the CPM limit (last 30 days, at least 50 € spend)
  for r in
    select d.campaign_id, max(n.campaign_name) as name, round(sum(d.spend)) as ausgaben,
           round(1000 * sum(d.spend) / nullif(sum(d.impressions), 0), 2) as cpm
      from public.meta_ads_daily d
      join public.meta_kategorien_alle() k on k.campaign_id = d.campaign_id and k.kategorie = 'haus'
      left join public.meta_ads n on n.ad_id = d.ad_id
     where d.day >= current_date - 30
     group by d.campaign_id
    having sum(d.spend) >= 50 and 1000 * sum(d.spend) / nullif(sum(d.impressions), 0) > 20
     order by 3 desc limit 3 loop
    v_out := v_out || jsonb_build_object('id', 'cpm:' || r.campaign_id, 'regel', 'cpm_haus',
      'z', jsonb_build_object('kampagne', r.name, 'cpm', r.cpm, 'ausgaben', r.ausgaben, 'grenze', 20));
  end loop;

  -- 6 chance: tip-givers / referrals (this year, at least 5 leads, more than twice the average rate)
  for r in
    with q as (
      select x ->> 'quelle' as quelle, (x ->> 'leads')::int as leads, (x ->> 'auftrag')::int as auftrag
        from jsonb_array_elements(v_alle -> 'quellen') x where x ->> 'quelle' ~* 'tippgeber|empfehlung'
    )
    select sum(leads) as leads, sum(auftrag) as auftrag, string_agg(quelle, ', ' order by leads desc) as quellen,
           round(100.0 * sum(auftrag) / nullif(sum(leads), 0), 1) as rate,
           round(100.0 * ((v_alle -> 'schritte') ->> 'auftrag')::numeric / nullif(((v_alle -> 'schritte') ->> 'leads')::numeric, 0), 1) as schnitt
      from q
    having sum(leads) >= 5 loop
    if r.rate > 2 * r.schnitt then
      v_out := v_out || jsonb_build_object('id', 'chance:tippgeber', 'regel', 'chance',
        'z', jsonb_build_object('leads', r.leads, 'auftrag', r.auftrag, 'rate', r.rate, 'schnitt', r.schnitt, 'quellen', r.quellen));
    end if;
  end loop;

  -- 7 data gaps in the nightly feeds
  for r in select * from (values
      ('meta', (select max(day)::timestamptz from public.meta_ads_daily)),
      ('vibetrack', (select max(ts) from public.vibetrack_conversions)),
      ('onoffice', (select max(synced_at) from public.onoffice_auftraege))) x(feed, stand) loop
    if r.stand is null or r.stand < now() - interval '2 days' then
      v_out := v_out || jsonb_build_object('id', 'luecke:' || r.feed, 'regel', 'luecke',
        'z', jsonb_build_object('feed', r.feed, 'stand', r.stand));
    end if;
  end loop;

  -- 8 campaigns with spend in the last 90 days whose category nobody has confirmed yet (new campaigns, 0079)
  for r in
    select count(*) as n, round(sum(z.ausgaben)) as ausgaben,
           string_agg(coalesce(nm.campaign_name, z.campaign_id), ', ' order by z.ausgaben desc) as namen
      from (select d.campaign_id, sum(d.spend) as ausgaben from public.meta_ads_daily d
             where d.day >= current_date - 90 group by 1 having sum(d.spend) > 0) z
      left join (select distinct on (campaign_id) campaign_id, campaign_name from public.meta_ads
                  where campaign_id is not null order by campaign_id, updated_at desc) nm on nm.campaign_id = z.campaign_id
     where not exists (select 1 from public.meta_kampagnen_kategorie k where k.campaign_id = z.campaign_id)
    having count(*) > 0 loop
    v_out := v_out || jsonb_build_object('id', 'kategorie:offen', 'regel', 'kategorie',
      'z', jsonb_build_object('n', r.n, 'ausgaben', r.ausgaben, 'namen', left(r.namen, 300)));
  end loop;

  -- 9 campaigns with spend in the last 90 days whose district nobody has confirmed yet (0078/0079)
  for r in
    select count(*) as n, round(sum(z.ausgaben)) as ausgaben,
           string_agg(coalesce(nm.campaign_name, z.campaign_id), ', ' order by z.ausgaben desc) as namen
      from (select d.campaign_id, sum(d.spend) as ausgaben from public.meta_ads_daily d
             where d.day >= current_date - 90 group by 1 having sum(d.spend) > 0) z
      left join (select distinct on (campaign_id) campaign_id, campaign_name from public.meta_ads
                  where campaign_id is not null order by campaign_id, updated_at desc) nm on nm.campaign_id = z.campaign_id
     where not exists (select 1 from public.meta_kampagnen_kreis k where k.campaign_id = z.campaign_id)
    having count(*) > 0 loop
    v_out := v_out || jsonb_build_object('id', 'landkreis:offen', 'regel', 'landkreis',
      'z', jsonb_build_object('n', r.n, 'ausgaben', r.ausgaben, 'namen', left(r.namen, 300)));
  end loop;

  -- hide "not now" and started ones
  select count(*) into v_hidden from public.kennzahlen_vorschlag_status where bis >= current_date and status = 'weg';
  return jsonb_build_object(
    'vorschlaege', (select coalesce(jsonb_agg(v order by n), '[]'::jsonb) from jsonb_array_elements(v_out) with ordinality as e(v, n)
                     where not exists (select 1 from public.kennzahlen_vorschlag_status st
                                        where st.id = v ->> 'id' and st.bis >= current_date)),
    'versteckt', v_hidden,
    'gestartet', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ticket', ticket_key, 'am', am) order by am desc), '[]'::jsonb)
                    from public.kennzahlen_vorschlag_status where status = 'gestartet' and bis >= current_date),
    'stand', jsonb_build_object('akquise', (select max(stand) from public.acq_importe), 'meta', (select max(day) from public.meta_ads_daily)));
end;
$$;
revoke all on function public.kennzahlen_vorschlaege() from public, anon;
grant execute on function public.kennzahlen_vorschlaege() to authenticated, service_role;
