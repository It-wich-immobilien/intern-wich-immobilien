-- =====================================================================
-- intern-wich-immobilien – KPI overview with targets (traffic lights) and leads per week, WICH-7.5
-- (Caleb 08.12.2026, built after Niclas's prototype "Fassung 6", page "Zahlen › Überblick")
--
--  Six targets with a traffic light (green = on target, yellow = within 25 %, red = further off):
--    auftraege_monat   mandates in the last full month (onOffice, "Auftrag von", Kauf)      at least 13
--    lead_termin       lead → appointment, this year (Akquise)                               at least 30 %
--    termin_auftrag    appointment → mandate, this year (Akquise)                            at least 60 %
--    lead_auftrag      lead → mandate, this year (Akquise)                                   at least 10 %
--    kosten_lead       Meta spend per seller lead from Meta, this year (Meta + VibeTrack)    at most 200 €
--    kosten_auftrag    Meta spend per mandate from Meta campaigns (Akquise ↔ VibeTrack)      at most 500 €
--  Starting values = the targets in Niclas's Akquise tool (CEO dashboard, read 30.11.2026, Fassung 6).
--  Admins can change them; every change is stored with who and when.
--  Plus: seller leads per week (VibeTrack, all sources), last 26 weeks.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0070.
-- =====================================================================

create table if not exists public.kennzahlen_ziele (
  key           text primary key check (key in ('auftraege_monat', 'lead_termin', 'termin_auftrag', 'lead_auftrag', 'kosten_lead', 'kosten_auftrag')),
  wert          numeric not null check (wert > 0),
  geaendert_von uuid references auth.users (id) on delete set null,
  geaendert_am  timestamptz not null default now()
);
insert into public.kennzahlen_ziele (key, wert) values
  ('auftraege_monat', 13), ('lead_termin', 30), ('termin_auftrag', 60),
  ('lead_auftrag', 10), ('kosten_lead', 200), ('kosten_auftrag', 500)
on conflict (key) do nothing;
alter table public.kennzahlen_ziele enable row level security;
revoke all on table public.kennzahlen_ziele from anon, authenticated;
grant all on table public.kennzahlen_ziele to service_role;

create or replace function public.kennzahlen_ziel_set(p_key text, p_wert numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  update public.kennzahlen_ziele set wert = p_wert, geaendert_von = auth.uid(), geaendert_am = now() where key = p_key;
  if not found then
    raise exception 'unknown target %', p_key;
  end if;
end;
$$;
revoke all on function public.kennzahlen_ziel_set(text, numeric) from public, anon;
grant execute on function public.kennzahlen_ziel_set(text, numeric) to authenticated, service_role;

create or replace function public.kennzahlen_ueberblick()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_jahr     date := date_trunc('year', current_date)::date;
  v_monat    date := (date_trunc('month', current_date) - interval '1 month')::date;  -- last full month
  v_trichter jsonb;
  v_res      jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  v_trichter := public.kennzahlen_trichter(v_jahr, current_date, false) -> 'schritte';

  select jsonb_build_object(
    'ziele', (select jsonb_object_agg(key, jsonb_build_object('wert', wert, 'geaendert_am', geaendert_am)) from public.kennzahlen_ziele),
    'monat', v_monat,
    'jahr', v_jahr,
    'ist', jsonb_build_object(
      'auftraege_monat', (select count(*) from public.onoffice_auftraege
                            where lower(coalesce(vermarktungsart, '')) = 'kauf'
                              and auftrag_am >= v_monat and auftrag_am < (v_monat + interval '1 month')::date),
      'auftraege_laufend', (select count(*) from public.onoffice_auftraege
                              where lower(coalesce(vermarktungsart, '')) = 'kauf' and auftrag_am >= date_trunc('month', current_date)::date),
      'leads', coalesce((v_trichter ->> 'leads')::int, 0),
      'termine', coalesce((v_trichter ->> 'termin')::int, 0),
      'auftraege', coalesce((v_trichter ->> 'auftrag')::int, 0),
      'meta_ausgaben_jahr', (select coalesce(sum(ausgaben), 0) from public.kennzahlen_monat where monat >= v_jahr),
      'meta_verkaeufer_leads_jahr', (select coalesce(sum(verkaeufer_leads_meta), 0) from public.kennzahlen_monat where monat >= v_jahr),
      'kampagnen_ausgaben', (select coalesce(sum(ausgaben), 0) from public.kennzahlen_acq_kampagnen),
      'kampagnen_auftraege', (select coalesce(sum(auftraege), 0) from public.kennzahlen_acq_kampagnen)),
    -- seller leads per week (VibeTrack = website, all sources), last 26 full or running weeks, gaps filled with 0
    'wochen', (select coalesce(jsonb_agg(jsonb_build_object('woche', w.woche, 'leads', coalesce(l.n, 0)) order by w.woche), '[]'::jsonb)
                 from generate_series(date_trunc('week', current_date) - interval '25 weeks', date_trunc('week', current_date), interval '1 week') as w(woche)
                 left join (select date_trunc('week', tag) as woche, count(*) as n
                              from public.kennzahlen_vt_ziele where gruppe = 'verkaeufer' and tag >= current_date - 190
                             group by 1) l on l.woche = w.woche),
    'stand', jsonb_build_object(
      'akquise', (select max(stand) from public.acq_importe),
      'onoffice', (select max(synced_at) from public.onoffice_auftraege),
      'vibetrack', (select max(ts) from public.vibetrack_conversions),
      'meta', (select max(day) from public.meta_ads_daily))
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_ueberblick() from public, anon;
grant execute on function public.kennzahlen_ueberblick() to authenticated, service_role;
