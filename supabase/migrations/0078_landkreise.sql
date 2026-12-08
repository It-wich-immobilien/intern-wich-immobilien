-- =====================================================================
-- intern-wich-immobilien – what advertising brings per district (Landkreis), WICH-7.8 (Caleb 08.12.2026,
-- after Niclas's Fassung 6, "Zahlen › Landkreise")
--
--  Per district and period:
--    Meta spend         campaigns assigned to the district (suggested from the campaign name, admin confirms;
--                       a campaign for several districts is split equally; "Oberfranken (übergreifend)" separately)
--    seller leads       VibeTrack seller leads from those campaigns (split like the spend)
--    mandates / sold    onOffice (read only): "Auftrag von" / notary date in the period, district from the postcode
--    commission         onOffice net commission of the sales in the period
--    per ad euro        commission ÷ Meta spend – an APPROXIMATION: the commission is from every source, the spend
--                       only Meta; per lead it becomes exact with WICH-18.
--  Postcode → district: the official list from the Akquise app (landkreise.ts, checked 13.09.2026 against the
--  official municipal data), 440 postcodes – so both tools assign the same way.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0077.
-- =====================================================================

create table if not exists public.plz_landkreis (
  plz        text primary key,
  landkreis  text not null
);
insert into public.plz_landkreis (plz, landkreis) values
  ('96268', 'Kronach'),
  ('96277', 'Kronach'),
  ('96317', 'Kronach'),
  ('96328', 'Kronach'),
  ('96332', 'Kronach'),
  ('96337', 'Kronach'),
  ('96342', 'Kronach'),
  ('96346', 'Kronach'),
  ('96349', 'Kronach'),
  ('96352', 'Kronach'),
  ('96355', 'Kronach'),
  ('96358', 'Kronach'),
  ('96361', 'Kronach'),
  ('96364', 'Kronach'),
  ('96365', 'Kronach'),
  ('96367', 'Kronach'),
  ('96369', 'Kronach'),
  ('95326', 'Kulmbach'),
  ('95336', 'Kulmbach'),
  ('95339', 'Kulmbach'),
  ('95346', 'Kulmbach'),
  ('95349', 'Kulmbach'),
  ('95352', 'Kulmbach'),
  ('95355', 'Kulmbach'),
  ('95356', 'Kulmbach'),
  ('95358', 'Kulmbach'),
  ('95359', 'Kulmbach'),
  ('95361', 'Kulmbach'),
  ('95362', 'Kulmbach'),
  ('95364', 'Kulmbach'),
  ('95365', 'Kulmbach'),
  ('95367', 'Kulmbach'),
  ('95369', 'Kulmbach'),
  ('95499', 'Kulmbach'),
  ('95502', 'Kulmbach'),
  ('95509', 'Kulmbach'),
  ('95512', 'Kulmbach'),
  ('96197', 'Kulmbach'),
  ('96215', 'Lichtenfels'),
  ('96224', 'Lichtenfels'),
  ('96231', 'Lichtenfels'),
  ('96247', 'Lichtenfels'),
  ('96250', 'Lichtenfels'),
  ('96257', 'Lichtenfels'),
  ('96260', 'Lichtenfels'),
  ('96264', 'Lichtenfels'),
  ('96272', 'Lichtenfels'),
  ('96275', 'Lichtenfels'),
  ('96145', 'Coburg'),
  ('96237', 'Coburg'),
  ('96242', 'Coburg'),
  ('96253', 'Coburg'),
  ('96269', 'Coburg'),
  ('96271', 'Coburg'),
  ('96274', 'Coburg'),
  ('96279', 'Coburg'),
  ('96450', 'Coburg'),
  ('96465', 'Coburg'),
  ('96472', 'Coburg'),
  ('96476', 'Coburg'),
  ('96479', 'Coburg'),
  ('96482', 'Coburg'),
  ('96484', 'Coburg'),
  ('96486', 'Coburg'),
  ('96487', 'Coburg'),
  ('96489', 'Coburg'),
  ('96490', 'Coburg'),
  ('91332', 'Bamberg'),
  ('96047', 'Bamberg'),
  ('96049', 'Bamberg'),
  ('96050', 'Bamberg'),
  ('96051', 'Bamberg'),
  ('96052', 'Bamberg'),
  ('96103', 'Bamberg'),
  ('96110', 'Bamberg'),
  ('96114', 'Bamberg'),
  ('96117', 'Bamberg'),
  ('96120', 'Bamberg'),
  ('96123', 'Bamberg'),
  ('96129', 'Bamberg'),
  ('96132', 'Bamberg'),
  ('96135', 'Bamberg'),
  ('96138', 'Bamberg'),
  ('96146', 'Bamberg'),
  ('96148', 'Bamberg'),
  ('96149', 'Bamberg'),
  ('96154', 'Bamberg'),
  ('96155', 'Bamberg'),
  ('96157', 'Bamberg'),
  ('96158', 'Bamberg'),
  ('96161', 'Bamberg'),
  ('96163', 'Bamberg'),
  ('96164', 'Bamberg'),
  ('96167', 'Bamberg'),
  ('96169', 'Bamberg'),
  ('96170', 'Bamberg'),
  ('96173', 'Bamberg'),
  ('96175', 'Bamberg'),
  ('96178', 'Bamberg'),
  ('96179', 'Bamberg'),
  ('96182', 'Bamberg'),
  ('96185', 'Bamberg'),
  ('96187', 'Bamberg'),
  ('96191', 'Bamberg'),
  ('96194', 'Bamberg'),
  ('96196', 'Bamberg'),
  ('96199', 'Bamberg'),
  ('91257', 'Bayreuth'),
  ('91278', 'Bayreuth'),
  ('91282', 'Bayreuth'),
  ('91287', 'Bayreuth'),
  ('91289', 'Bayreuth'),
  ('91344', 'Bayreuth'),
  ('91347', 'Bayreuth'),
  ('95444', 'Bayreuth'),
  ('95445', 'Bayreuth'),
  ('95447', 'Bayreuth'),
  ('95448', 'Bayreuth'),
  ('95460', 'Bayreuth'),
  ('95463', 'Bayreuth'),
  ('95466', 'Bayreuth'),
  ('95469', 'Bayreuth'),
  ('95473', 'Bayreuth'),
  ('95482', 'Bayreuth'),
  ('95485', 'Bayreuth'),
  ('95488', 'Bayreuth'),
  ('95490', 'Bayreuth'),
  ('95491', 'Bayreuth'),
  ('95493', 'Bayreuth'),
  ('95494', 'Bayreuth'),
  ('95496', 'Bayreuth'),
  ('95497', 'Bayreuth'),
  ('95500', 'Bayreuth'),
  ('95503', 'Bayreuth'),
  ('95511', 'Bayreuth'),
  ('95515', 'Bayreuth'),
  ('95517', 'Bayreuth'),
  ('95686', 'Bayreuth'),
  ('95694', 'Bayreuth'),
  ('96142', 'Bayreuth'),
  ('95028', 'Hof'),
  ('95030', 'Hof'),
  ('95032', 'Hof'),
  ('95111', 'Hof'),
  ('95119', 'Hof'),
  ('95126', 'Hof'),
  ('95131', 'Hof'),
  ('95138', 'Hof'),
  ('95145', 'Hof'),
  ('95152', 'Hof'),
  ('95176', 'Hof'),
  ('95179', 'Hof'),
  ('95180', 'Hof'),
  ('95182', 'Hof'),
  ('95183', 'Hof'),
  ('95185', 'Hof'),
  ('95188', 'Hof'),
  ('95189', 'Hof'),
  ('95191', 'Hof'),
  ('95192', 'Hof'),
  ('95194', 'Hof'),
  ('95197', 'Hof'),
  ('95213', 'Hof'),
  ('95233', 'Hof'),
  ('95234', 'Hof'),
  ('95236', 'Hof'),
  ('95237', 'Hof'),
  ('95239', 'Hof'),
  ('95100', 'Wunsiedel'),
  ('95158', 'Wunsiedel'),
  ('95163', 'Wunsiedel'),
  ('95168', 'Wunsiedel'),
  ('95173', 'Wunsiedel'),
  ('95186', 'Wunsiedel'),
  ('95195', 'Wunsiedel'),
  ('95199', 'Wunsiedel'),
  ('95615', 'Wunsiedel'),
  ('95632', 'Wunsiedel'),
  ('95659', 'Wunsiedel'),
  ('95680', 'Wunsiedel'),
  ('95691', 'Wunsiedel'),
  ('95697', 'Wunsiedel'),
  ('95706', 'Wunsiedel'),
  ('95707', 'Wunsiedel'),
  ('95709', 'Wunsiedel'),
  ('96106', 'Haßberge'),
  ('96126', 'Haßberge'),
  ('96151', 'Haßberge'),
  ('96166', 'Haßberge'),
  ('96176', 'Haßberge'),
  ('96181', 'Haßberge'),
  ('96184', 'Haßberge'),
  ('96188', 'Haßberge'),
  ('96190', 'Haßberge'),
  ('97437', 'Haßberge'),
  ('97461', 'Haßberge'),
  ('97475', 'Haßberge'),
  ('97478', 'Haßberge'),
  ('97483', 'Haßberge'),
  ('97486', 'Haßberge'),
  ('97491', 'Haßberge'),
  ('97494', 'Haßberge'),
  ('97496', 'Haßberge'),
  ('97500', 'Haßberge'),
  ('97503', 'Haßberge'),
  ('97514', 'Haßberge'),
  ('97519', 'Haßberge'),
  ('97522', 'Haßberge'),
  ('97531', 'Haßberge'),
  ('97539', 'Haßberge'),
  ('91077', 'Forchheim'),
  ('91090', 'Forchheim'),
  ('91094', 'Forchheim'),
  ('91099', 'Forchheim'),
  ('91286', 'Forchheim'),
  ('91301', 'Forchheim'),
  ('91316', 'Forchheim'),
  ('91320', 'Forchheim'),
  ('91322', 'Forchheim'),
  ('91327', 'Forchheim'),
  ('91330', 'Forchheim'),
  ('91336', 'Forchheim'),
  ('91338', 'Forchheim'),
  ('91346', 'Forchheim'),
  ('91349', 'Forchheim'),
  ('91352', 'Forchheim'),
  ('91353', 'Forchheim'),
  ('91355', 'Forchheim'),
  ('91356', 'Forchheim'),
  ('91358', 'Forchheim'),
  ('91359', 'Forchheim'),
  ('91361', 'Forchheim'),
  ('91362', 'Forchheim'),
  ('91364', 'Forchheim'),
  ('91365', 'Forchheim'),
  ('91367', 'Forchheim'),
  ('91369', 'Forchheim'),
  ('90402', 'Nürnberg'),
  ('90403', 'Nürnberg'),
  ('90408', 'Nürnberg'),
  ('90409', 'Nürnberg'),
  ('90411', 'Nürnberg'),
  ('90419', 'Nürnberg'),
  ('90425', 'Nürnberg'),
  ('90427', 'Nürnberg'),
  ('90429', 'Nürnberg'),
  ('90431', 'Nürnberg'),
  ('90439', 'Nürnberg'),
  ('90441', 'Nürnberg'),
  ('90443', 'Nürnberg'),
  ('90449', 'Nürnberg'),
  ('90451', 'Nürnberg'),
  ('90453', 'Nürnberg'),
  ('90455', 'Nürnberg'),
  ('90459', 'Nürnberg'),
  ('90461', 'Nürnberg'),
  ('90469', 'Nürnberg'),
  ('90471', 'Nürnberg'),
  ('90473', 'Nürnberg'),
  ('90475', 'Nürnberg'),
  ('90478', 'Nürnberg'),
  ('90480', 'Nürnberg'),
  ('90482', 'Nürnberg'),
  ('90489', 'Nürnberg'),
  ('90491', 'Nürnberg'),
  ('90518', 'Nürnberger Land'),
  ('90537', 'Nürnberger Land'),
  ('90552', 'Nürnberger Land'),
  ('90559', 'Nürnberger Land'),
  ('90567', 'Nürnberger Land'),
  ('90571', 'Nürnberger Land'),
  ('90592', 'Nürnberger Land'),
  ('90607', 'Nürnberger Land'),
  ('90610', 'Nürnberger Land'),
  ('91207', 'Nürnberger Land'),
  ('91217', 'Nürnberger Land'),
  ('91220', 'Nürnberger Land'),
  ('91224', 'Nürnberger Land'),
  ('91227', 'Nürnberger Land'),
  ('91230', 'Nürnberger Land'),
  ('91233', 'Nürnberger Land'),
  ('91235', 'Nürnberger Land'),
  ('91236', 'Nürnberger Land'),
  ('91238', 'Nürnberger Land'),
  ('91239', 'Nürnberger Land'),
  ('91241', 'Nürnberger Land'),
  ('91242', 'Nürnberger Land'),
  ('91244', 'Nürnberger Land'),
  ('91245', 'Nürnberger Land'),
  ('91247', 'Nürnberger Land'),
  ('91284', 'Nürnberger Land'),
  ('90762', 'Fürth'),
  ('90763', 'Fürth'),
  ('90765', 'Fürth'),
  ('90766', 'Fürth'),
  ('90768', 'Fürth'),
  ('90513', 'Fürth (Land)'),
  ('90522', 'Fürth (Land)'),
  ('90547', 'Fürth (Land)'),
  ('90556', 'Fürth (Land)'),
  ('90574', 'Fürth (Land)'),
  ('90579', 'Fürth (Land)'),
  ('90587', 'Fürth (Land)'),
  ('90613', 'Fürth (Land)'),
  ('90614', 'Fürth (Land)'),
  ('90617', 'Fürth (Land)'),
  ('91452', 'Fürth (Land)'),
  ('91052', 'Erlangen'),
  ('91054', 'Erlangen'),
  ('91056', 'Erlangen'),
  ('91058', 'Erlangen'),
  ('96515', 'Sonneberg'),
  ('96523', 'Sonneberg'),
  ('96524', 'Sonneberg'),
  ('96528', 'Sonneberg'),
  ('96529', 'Sonneberg'),
  ('98724', 'Sonneberg'),
  ('98746', 'Sonneberg'),
  ('98527', 'Hildburghausen'),
  ('98530', 'Hildburghausen'),
  ('98553', 'Hildburghausen'),
  ('98630', 'Hildburghausen'),
  ('98646', 'Hildburghausen'),
  ('98660', 'Hildburghausen'),
  ('98663', 'Hildburghausen'),
  ('98666', 'Hildburghausen'),
  ('98667', 'Hildburghausen'),
  ('98669', 'Hildburghausen'),
  ('98673', 'Hildburghausen'),
  ('98678', 'Hildburghausen'),
  ('90542', 'Erlangen-Höchstadt'),
  ('90562', 'Erlangen-Höchstadt'),
  ('91074', 'Erlangen-Höchstadt'),
  ('91080', 'Erlangen-Höchstadt'),
  ('91083', 'Erlangen-Höchstadt'),
  ('91085', 'Erlangen-Höchstadt'),
  ('91086', 'Erlangen-Höchstadt'),
  ('91088', 'Erlangen-Höchstadt'),
  ('91091', 'Erlangen-Höchstadt'),
  ('91093', 'Erlangen-Höchstadt'),
  ('91096', 'Erlangen-Höchstadt'),
  ('91097', 'Erlangen-Höchstadt'),
  ('91315', 'Erlangen-Höchstadt'),
  ('91325', 'Erlangen-Höchstadt'),
  ('91334', 'Erlangen-Höchstadt'),
  ('91341', 'Erlangen-Höchstadt'),
  ('91350', 'Erlangen-Höchstadt'),
  ('91475', 'Erlangen-Höchstadt'),
  ('91487', 'Erlangen-Höchstadt'),
  ('96172', 'Erlangen-Höchstadt'),
  ('96193', 'Erlangen-Höchstadt'),
  ('92681', 'Tirschenreuth'),
  ('92703', 'Tirschenreuth'),
  ('92717', 'Tirschenreuth'),
  ('95478', 'Tirschenreuth'),
  ('95505', 'Tirschenreuth'),
  ('95506', 'Tirschenreuth'),
  ('95508', 'Tirschenreuth'),
  ('95643', 'Tirschenreuth'),
  ('95652', 'Tirschenreuth'),
  ('95666', 'Tirschenreuth'),
  ('95671', 'Tirschenreuth'),
  ('95676', 'Tirschenreuth'),
  ('95679', 'Tirschenreuth'),
  ('95682', 'Tirschenreuth'),
  ('95683', 'Tirschenreuth'),
  ('95685', 'Tirschenreuth'),
  ('95688', 'Tirschenreuth'),
  ('95689', 'Tirschenreuth'),
  ('95692', 'Tirschenreuth'),
  ('95695', 'Tirschenreuth'),
  ('95698', 'Tirschenreuth'),
  ('95700', 'Tirschenreuth'),
  ('95701', 'Tirschenreuth'),
  ('95703', 'Tirschenreuth'),
  ('95704', 'Tirschenreuth'),
  ('07301', 'Saale-Orla-Kreis'),
  ('07343', 'Saale-Orla-Kreis'),
  ('07356', 'Saale-Orla-Kreis'),
  ('07366', 'Saale-Orla-Kreis'),
  ('07368', 'Saale-Orla-Kreis'),
  ('07381', 'Saale-Orla-Kreis'),
  ('07387', 'Saale-Orla-Kreis'),
  ('07389', 'Saale-Orla-Kreis'),
  ('07806', 'Saale-Orla-Kreis'),
  ('07819', 'Saale-Orla-Kreis'),
  ('07907', 'Saale-Orla-Kreis'),
  ('07922', 'Saale-Orla-Kreis'),
  ('07924', 'Saale-Orla-Kreis'),
  ('07926', 'Saale-Orla-Kreis'),
  ('07927', 'Saale-Orla-Kreis'),
  ('07929', 'Saale-Orla-Kreis'),
  ('97421', 'Schweinfurt'),
  ('97422', 'Schweinfurt'),
  ('97424', 'Schweinfurt'),
  ('97440', 'Schweinfurt'),
  ('97447', 'Schweinfurt'),
  ('97453', 'Schweinfurt'),
  ('97456', 'Schweinfurt'),
  ('97464', 'Schweinfurt'),
  ('97469', 'Schweinfurt'),
  ('97488', 'Schweinfurt'),
  ('97490', 'Schweinfurt'),
  ('97493', 'Schweinfurt'),
  ('97497', 'Schweinfurt'),
  ('97499', 'Schweinfurt'),
  ('97502', 'Schweinfurt'),
  ('97505', 'Schweinfurt'),
  ('97506', 'Schweinfurt'),
  ('97508', 'Schweinfurt'),
  ('97509', 'Schweinfurt'),
  ('97511', 'Schweinfurt'),
  ('97513', 'Schweinfurt'),
  ('97516', 'Schweinfurt'),
  ('97520', 'Schweinfurt'),
  ('97523', 'Schweinfurt'),
  ('97525', 'Schweinfurt'),
  ('97526', 'Schweinfurt'),
  ('97529', 'Schweinfurt'),
  ('97532', 'Schweinfurt'),
  ('97534', 'Schweinfurt'),
  ('97535', 'Schweinfurt'),
  ('97537', 'Schweinfurt'),
  ('07318', 'Saalfeld-Rudolstadt'),
  ('07330', 'Saalfeld-Rudolstadt'),
  ('07333', 'Saalfeld-Rudolstadt'),
  ('07338', 'Saalfeld-Rudolstadt'),
  ('07349', 'Saalfeld-Rudolstadt'),
  ('98631', 'Schmalkalden-Meiningen'),
  ('90599', 'Ansbach'),
  ('95519', 'Neustadt a.d. Waldnaab'),
  ('91275', 'Amberg-Sulzbach'),
  ('97702', 'Bad Kissingen'),
  ('06869', 'Wittenberg'),
  ('12437', 'Berlin'),
  ('12679', 'Berlin'),
  ('38444', 'Wolfsburg'),
  ('82544', 'Bad Tölz-Wolfratshausen'),
  ('85764', 'München (Land)'),
  ('93339', 'Kelheim')
on conflict (plz) do update set landkreis = excluded.landkreis;
alter table public.plz_landkreis enable row level security;
revoke all on table public.plz_landkreis from anon, authenticated;
grant all on table public.plz_landkreis to service_role;

-- the property's location from onOffice (postcode and town only – no street, no owner)
alter table public.onoffice_auftraege add column if not exists plz text;
alter table public.onoffice_auftraege add column if not exists ort text;

-- districts per Meta campaign (several possible, e.g. "Kronach + Kulmbach")
create table if not exists public.meta_kampagnen_kreis (
  campaign_id  text primary key,
  kreise       text[] not null check (cardinality(kreise) between 1 and 6),
  gesetzt_von  uuid references auth.users (id) on delete set null,
  gesetzt_am   timestamptz not null default now()
);
alter table public.meta_kampagnen_kreis enable row level security;
revoke all on table public.meta_kampagnen_kreis from anon, authenticated;
grant all on table public.meta_kampagnen_kreis to service_role;

-- the districts Wich works in (order = order on the page); "Oberfranken (übergreifend)" for campaigns for all
create or replace function public.wich_kreise()
returns text[]
language sql immutable set search_path = ''
as $$ select array['Coburg', 'Kronach', 'Lichtenfels', 'Kulmbach', 'Bamberg', 'Bayreuth', 'Hof', 'Forchheim', 'Wunsiedel', 'Oberfranken (übergreifend)'] $$;
grant execute on function public.wich_kreise() to authenticated, service_role;

-- suggestion from the campaign name: every district name in it; "Oberfranken"/"Investor" → übergreifend
create or replace function public.meta_kreis_vorschlag(p_name text)
returns text[]
language sql immutable set search_path = ''
as $$
  select case
    when p_name is null then null
    when coalesce(array_length(k.found, 1), 0) > 0 then k.found
    when p_name ~* 'oberfranken|investor|mehrfamilien|\mmfh\M' then array['Oberfranken (übergreifend)']
    else null
  end
  from (select array(select x from unnest(array['Coburg', 'Kronach', 'Lichtenfels', 'Kulmbach', 'Bamberg', 'Bayreuth', 'Hof', 'Forchheim', 'Wunsiedel']) x
                      where p_name ~* ('\m' || x || '\M')) as found) k;
$$;
grant execute on function public.meta_kreis_vorschlag(text) to authenticated, service_role;

create or replace function public.meta_kreis_set(p_campaign text, p_kreise text[])
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  if p_kreise is null or cardinality(p_kreise) = 0 then
    delete from public.meta_kampagnen_kreis where campaign_id = p_campaign;
  elsif not p_kreise <@ public.wich_kreise() then
    raise exception 'unknown district';
  else
    insert into public.meta_kampagnen_kreis (campaign_id, kreise, gesetzt_von) values (p_campaign, p_kreise, auth.uid())
    on conflict (campaign_id) do update set kreise = excluded.kreise, gesetzt_von = excluded.gesetzt_von, gesetzt_am = now();
  end if;
end;
$$;
revoke all on function public.meta_kreis_set(text, text[]) from public, anon;
grant execute on function public.meta_kreis_set(text, text[]) to authenticated, service_role;

create or replace function public.meta_kreis_vorschlaege_uebernehmen()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  insert into public.meta_kampagnen_kreis (campaign_id, kreise, gesetzt_von)
  select n.campaign_id, public.meta_kreis_vorschlag(n.campaign_name), auth.uid()
    from (select distinct on (campaign_id) campaign_id, campaign_name
            from public.meta_ads where campaign_id is not null order by campaign_id, updated_at desc) n
   where public.meta_kreis_vorschlag(n.campaign_name) is not null
     and not exists (select 1 from public.meta_kampagnen_kreis k where k.campaign_id = n.campaign_id)
  on conflict (campaign_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.meta_kreis_vorschlaege_uebernehmen() from public, anon;
grant execute on function public.meta_kreis_vorschlaege_uebernehmen() to authenticated, service_role;

create or replace function public.kennzahlen_landkreise(p_von date, p_bis date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  with namen as (
    select distinct on (campaign_id) campaign_id, campaign_name
      from public.meta_ads where campaign_id is not null order by campaign_id, updated_at desc
  ), kamp as (   -- every campaign with its districts (confirmed, else suggested)
    select n.campaign_id, n.campaign_name,
           coalesce(k.kreise, public.meta_kreis_vorschlag(n.campaign_name)) as kreise,
           k.kreise is not null as bestaetigt
      from namen n left join public.meta_kampagnen_kreis k on k.campaign_id = n.campaign_id
  ), spend as (
    select d.campaign_id, sum(d.spend) as ausgaben
      from public.meta_ads_daily d where d.day between p_von and p_bis group by 1 having sum(d.spend) > 0
  ), leads as (
    select meta_campaign_id as campaign_id, count(*) as n
      from public.kennzahlen_vt_ziele
     where gruppe = 'verkaeufer' and meta_campaign_id is not null and tag between p_von and p_bis
     group by 1
  ), je_kamp as (
    select k.campaign_id, k.campaign_name, k.kreise, k.bestaetigt,
           coalesce(s.ausgaben, 0) as ausgaben, coalesce(l.n, 0) as leads
      from kamp k left join spend s using (campaign_id) left join leads l using (campaign_id)
     where coalesce(s.ausgaben, 0) > 0 or coalesce(l.n, 0) > 0
  ), meta_kreis as (   -- split equally over the campaign's districts
    select kr as landkreis, sum(ausgaben / cardinality(kreise)) as ausgaben, sum(leads::numeric / cardinality(kreise)) as leads
      from je_kamp, unnest(kreise) kr where kreise is not null group by kr
  ), oo as (
    select coalesce(p.landkreis, 'Unbekannt') as landkreis, a.*
      from public.onoffice_auftraege a left join public.plz_landkreis p on p.plz = left(a.plz, 5)
     where lower(coalesce(a.vermarktungsart, '')) = 'kauf'
  ), oo_kreis as (
    select landkreis,
           count(*) filter (where auftrag_am between p_von and p_bis) as auftraege,
           count(*) filter (where notar_am between p_von and least(p_bis, current_date)) as verkauft,
           coalesce(sum(provision_netto) filter (where notar_am between p_von and least(p_bis, current_date)), 0) as provision
      from oo group by landkreis
  ), alle as (
    select coalesce(m.landkreis, o.landkreis) as landkreis,
           round(coalesce(m.ausgaben, 0)) as ausgaben, round(coalesce(m.leads, 0), 1) as leads,
           coalesce(o.auftraege, 0) as auftraege, coalesce(o.verkauft, 0) as verkauft, round(coalesce(o.provision, 0)) as provision
      from meta_kreis m full join oo_kreis o on o.landkreis = m.landkreis
  )
  select jsonb_build_object(
    'von', p_von, 'bis', p_bis,
    -- Wich's districts in fixed order (also with zeros), then other districts with activity
    'kreise', (select coalesce(jsonb_agg(to_jsonb(x) order by x.ord, x.provision desc), '[]'::jsonb) from (
        select a.*, coalesce(array_position(public.wich_kreise(), a.landkreis), 100) as ord
          from alle a where a.landkreis <> 'Unbekannt'
           and (a.landkreis = any(public.wich_kreise()) or a.auftraege > 0 or a.verkauft > 0)
        union all
        select w, 0, 0, 0, 0, 0, array_position(public.wich_kreise(), w)
          from unnest(public.wich_kreise()) w where not exists (select 1 from alle a where a.landkreis = w)) x),
    'unbekannt', (select jsonb_build_object('auftraege', auftraege, 'verkauft', verkauft) from oo_kreis where landkreis = 'Unbekannt'),
    'ohne_kreis', (select jsonb_build_object('kampagnen', count(*), 'ausgaben', round(coalesce(sum(ausgaben), 0)))
                     from je_kamp where kreise is null),
    'kampagnen', (select coalesce(jsonb_agg(jsonb_build_object('campaign_id', campaign_id, 'name', coalesce(campaign_name, campaign_id),
                     'kreise', kreise, 'bestaetigt', bestaetigt, 'ausgaben', round(ausgaben), 'leads', leads) order by ausgaben desc), '[]'::jsonb)
                    from je_kamp),
    'plz_fehlt', (select count(*) from public.onoffice_auftraege where plz is null),
    'stand', (select max(synced_at) from public.onoffice_auftraege)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_landkreise(date, date) from public, anon;
grant execute on function public.kennzahlen_landkreise(date, date) to authenticated, service_role;
