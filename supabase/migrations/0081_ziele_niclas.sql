-- =====================================================================
-- intern-wich-immobilien – Niclas's targets of 09.12.2026 (WICH-7.8)
--
--  Niclas (e-mail 09.12.2026):
--    Aufträge im Monat         minimum 10, target 13 (should grow over time)
--    Lead → Termin             minimum 43 %, target 50 %  (Termin = the consultation on site took place)
--    Termin → Auftrag          minimum 50 %, target 60 %
--    Lead → Auftrag            minimum 21 %, target 30 %
--    Werbekosten je qualifizierter Anfrage   at most 375 €; green up to 375 €, yellow up to 500 €, red from 501 €
--    ROAS (replaces "Werbekosten je Auftrag")  at least 6
--      ROAS = expected commission of the mandates from ads ÷ ad spend, always a whole month;
--      expected commission = asking price × commission rate, net, when the mandate is signed.
--      Not counted: other proven origin (e.g. referral), sale start > 3 months later, dormant, withdrawn in 4 weeks.
--      Needs the Akquise data (WICH-18) → shown grey until then; no estimate.
--    Traffic light 1–4 and ROAS: green from the target, yellow from three quarters of it, otherwise red.
--  Open with Niclas: rule for "growing", whether the light uses target or minimum, what "qualified" means.
--
--  Changes: kennzahlen_ziele gets "minimum" and "gelb_bis" (yellow limit for costs) and the key "roas";
--  kennzahlen_ziel_setzen() sets all three; kennzahlen_ueberblick() returns them. "kosten_auftrag" stays in the
--  table (history) but is no longer shown.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0080.
-- =====================================================================

alter table public.kennzahlen_ziele add column if not exists minimum  numeric check (minimum is null or minimum > 0);
alter table public.kennzahlen_ziele add column if not exists gelb_bis numeric check (gelb_bis is null or gelb_bis > 0);
alter table public.kennzahlen_ziele drop constraint if exists kennzahlen_ziele_key_check;
alter table public.kennzahlen_ziele add constraint kennzahlen_ziele_key_check
  check (key in ('auftraege_monat', 'lead_termin', 'termin_auftrag', 'lead_auftrag', 'kosten_lead', 'kosten_auftrag', 'roas'));

insert into public.kennzahlen_ziele (key, wert) values ('roas', 6) on conflict (key) do nothing;
update public.kennzahlen_ziele set minimum = 10,   wert = 13,  gelb_bis = null, geaendert_am = now() where key = 'auftraege_monat';
update public.kennzahlen_ziele set minimum = 43,   wert = 50,  gelb_bis = null, geaendert_am = now() where key = 'lead_termin';
update public.kennzahlen_ziele set minimum = 50,   wert = 60,  gelb_bis = null, geaendert_am = now() where key = 'termin_auftrag';
update public.kennzahlen_ziele set minimum = 21,   wert = 30,  gelb_bis = null, geaendert_am = now() where key = 'lead_auftrag';
update public.kennzahlen_ziele set minimum = null, wert = 375, gelb_bis = 500,  geaendert_am = now() where key = 'kosten_lead';
update public.kennzahlen_ziele set minimum = null, wert = 6,   gelb_bis = null, geaendert_am = now() where key = 'roas';

-- set target, minimum (higher-is-better targets) and yellow limit (costs); admins only
create or replace function public.kennzahlen_ziel_setzen(p_key text, p_wert numeric, p_minimum numeric default null, p_gelb_bis numeric default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  if p_wert is null or p_wert <= 0 then
    raise exception 'invalid';
  end if;
  if p_minimum is not null and (p_minimum <= 0 or p_minimum > p_wert) then
    raise exception 'minimum must be between 0 and the target';
  end if;
  if p_gelb_bis is not null and p_gelb_bis < p_wert then
    raise exception 'yellow limit must be at least the target';
  end if;
  update public.kennzahlen_ziele
     set wert = p_wert, minimum = p_minimum, gelb_bis = p_gelb_bis, geaendert_von = auth.uid(), geaendert_am = now()
   where key = p_key;
  if not found then
    raise exception 'unknown target %', p_key;
  end if;
end;
$$;
revoke all on function public.kennzahlen_ziel_setzen(text, numeric, numeric, numeric) from public, anon;
grant execute on function public.kennzahlen_ziel_setzen(text, numeric, numeric, numeric) to authenticated, service_role;

create or replace function public.kennzahlen_ueberblick()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_jahr     date := date_trunc('year', current_date)::date;
  v_monat    date := (date_trunc('month', current_date) - interval '1 month')::date;  -- last full month
  v_trichter jsonb;
  v_meta     jsonb;
  v_res      jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  v_trichter := public.kennzahlen_trichter(v_jahr, current_date, false) -> 'schritte';
  v_meta     := public.kennzahlen_trichter(v_jahr, current_date, true) -> 'schritte';   -- "Nur Meta" (0065 rule)

  select jsonb_build_object(
    'ziele', (select jsonb_object_agg(key, jsonb_build_object('wert', wert, 'minimum', minimum, 'gelb_bis', gelb_bis, 'geaendert_am', geaendert_am))
               from public.kennzahlen_ziele),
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
      -- per mandate: ALL Meta spend this year ÷ mandates from Meta leads this year (same rule as "Nur Meta" in the funnel).
      -- 0071 used only contacts matched by e-mail (few) against the full spend of their campaigns → far too high.
      'meta_auftraege_jahr', coalesce((v_meta ->> 'auftrag')::int, 0),
      'meta_leads_akquise_jahr', coalesce((v_meta ->> 'leads')::int, 0)),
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

notify pgrst, 'reload schema';
