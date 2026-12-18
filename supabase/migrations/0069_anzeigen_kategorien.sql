-- =====================================================================
-- intern-wich-immobilien – ad categories with their own measure, WICH-7.5 (Niclas 07.12.2026, e-mail + funnel sketch)
--
--  Final categories (Niclas, e-mail 07.12.2026 17:16) and their measure:
--    suchauftrag      Suchauftrag + Investor/Mehrfamilienhaus   leads (seller leads, VibeTrack)   stage 3
--    erstgespraech    Erstgespräch                              leads                              stage 3
--    retargeting      Retargeting (different setup)             traffic (link clicks), CPM        stage 3
--    vertrauen        Vertrauen, Bekanntheit                    impressions, CPM                  stage 1
--    haus             Haus-Werbung                              traffic, CPM max 20 €             stage 2 ("Anlässe", builds retargeting)
--    personal         Personal                                  soft lead = conversion (applications)  outside the funnel
--  Sketch: 1 Bekanntheit/Trust → 2 Anlässe (build retargeting, traffic, CPM max 20 €) → 3 Leads (Erstgespräch,
--  Suchauftrag) + Retargeting (traffic, CPM); at the tip: leads.
--
--  Every Meta campaign gets ONE category. Wich Intern suggests one from the campaign name (meta_kategorie_vorschlag);
--  an admin confirms or changes it (meta_kategorie_set). Unconfirmed suggestions count, but are marked.
--  The measure per category is computed in kennzahlen_kategorien (one place, no numbers typed by hand).
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0068.
-- =====================================================================

create table if not exists public.meta_kampagnen_kategorie (
  campaign_id  text primary key,
  kategorie    text not null check (kategorie in ('suchauftrag', 'erstgespraech', 'retargeting', 'vertrauen', 'haus', 'personal')),
  gesetzt_von  uuid references auth.users (id) on delete set null,
  gesetzt_am   timestamptz not null default now()
);
alter table public.meta_kampagnen_kategorie enable row level security;
revoke all on table public.meta_kampagnen_kategorie from anon, authenticated;
grant all on table public.meta_kampagnen_kategorie to service_role;

-- suggestion from the campaign name (order matters: retargeting and recruiting before the general words)
create or replace function public.meta_kategorie_vorschlag(p_name text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_name ~* 'retarget|remarket' then 'retargeting'
    when p_name ~* 'personal|recruit|bewerb|karriere|stelle|\mjobs?\M|mitarbeiter' then 'personal'
    when p_name ~* 'suchauftrag|investor|mehrfamilien|\mmfh\M' then 'suchauftrag'
    when p_name ~* 'erstgespr|bewertung|wertermittlung|\mleads?\M' then 'erstgespraech'
    when p_name ~* 'vertrauen|bekanntheit|marke|reichweite|awareness|branding' then 'vertrauen'
    when p_name ~* 'haus|objekt|immobilie|expos|verkauf|traffic' then 'haus'
    else null
  end;
$$;
revoke all on function public.meta_kategorie_vorschlag(text) from public, anon;
grant execute on function public.meta_kategorie_vorschlag(text) to authenticated, service_role;

-- admin sets (or with null: removes) the category of a campaign
create or replace function public.meta_kategorie_set(p_campaign text, p_kategorie text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  if p_kategorie is null or p_kategorie = '' then
    delete from public.meta_kampagnen_kategorie where campaign_id = p_campaign;
  else
    insert into public.meta_kampagnen_kategorie (campaign_id, kategorie, gesetzt_von, gesetzt_am)
    values (p_campaign, p_kategorie, auth.uid(), now())
    on conflict (campaign_id) do update set kategorie = excluded.kategorie, gesetzt_von = excluded.gesetzt_von, gesetzt_am = now();
  end if;
end;
$$;
revoke all on function public.meta_kategorie_set(text, text) from public, anon;
grant execute on function public.meta_kategorie_set(text, text) to authenticated, service_role;

-- admin confirms all current suggestions at once (only campaigns without a category and with a suggestion)
create or replace function public.meta_kategorie_vorschlaege_uebernehmen()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;
  insert into public.meta_kampagnen_kategorie (campaign_id, kategorie, gesetzt_von)
  select n.campaign_id, public.meta_kategorie_vorschlag(n.campaign_name), auth.uid()
    from (select distinct on (campaign_id) campaign_id, campaign_name
            from public.meta_ads where campaign_id is not null order by campaign_id, updated_at desc) n
   where public.meta_kategorie_vorschlag(n.campaign_name) is not null
     and not exists (select 1 from public.meta_kampagnen_kategorie k where k.campaign_id = n.campaign_id)
  on conflict (campaign_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.meta_kategorie_vorschlaege_uebernehmen() from public, anon;
grant execute on function public.meta_kategorie_vorschlaege_uebernehmen() to authenticated, service_role;

-- figures per category and per campaign for the last p_tage days (only campaigns with spend in that time)
create or replace function public.kennzahlen_kategorien(p_tage integer default 90)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_von date := current_date - greatest(coalesce(p_tage, 90), 1);
  v_res jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed';
  end if;

  with namen as (
    select distinct on (campaign_id) campaign_id, campaign_name
      from public.meta_ads where campaign_id is not null order by campaign_id, updated_at desc
  ), zahlen as (
    select d.campaign_id, sum(d.spend) as ausgaben, sum(d.impressions) as impressionen,
           sum(d.link_clicks) as link_klicks, sum(d.leads) as meta_leads, max(d.day) as letzter_tag
      from public.meta_ads_daily d where d.day >= v_von and d.campaign_id is not null
     group by 1 having sum(d.spend) > 0
  ), vt as (
    select meta_campaign_id as campaign_id,
           count(*) filter (where gruppe = 'verkaeufer') as verkaeufer_leads,
           count(*) filter (where gruppe = 'recruiting') as bewerbungen
      from public.kennzahlen_vt_ziele
     where meta_campaign_id is not null and (tag is null or tag >= v_von)
     group by 1
  ), k as (
    select z.campaign_id, coalesce(n.campaign_name, z.campaign_id) as name,
           coalesce(m.kategorie, public.meta_kategorie_vorschlag(n.campaign_name)) as kategorie,
           m.kategorie is not null as bestaetigt,
           z.ausgaben, z.impressionen, z.link_klicks, z.meta_leads, z.letzter_tag,
           coalesce(v.verkaeufer_leads, 0) as verkaeufer_leads, coalesce(v.bewerbungen, 0) as bewerbungen
      from zahlen z
      left join namen n on n.campaign_id = z.campaign_id
      left join public.meta_kampagnen_kategorie m on m.campaign_id = z.campaign_id
      left join vt v on v.campaign_id = z.campaign_id
  )
  select jsonb_build_object(
    'von', v_von,
    'kategorien', (select coalesce(jsonb_object_agg(x.kategorie, to_jsonb(x) - 'kategorie'), '{}'::jsonb) from (
        select coalesce(kategorie, 'ohne') as kategorie, count(*) as kampagnen,
               count(*) filter (where not bestaetigt) as vorschlaege,
               sum(ausgaben) as ausgaben, sum(impressionen) as impressionen, sum(link_klicks) as link_klicks,
               sum(meta_leads) as meta_leads, sum(verkaeufer_leads) as verkaeufer_leads, sum(bewerbungen) as bewerbungen
          from k group by 1) x),
    'kampagnen', (select coalesce(jsonb_agg(to_jsonb(k) order by k.ausgaben desc), '[]'::jsonb) from k)
  ) into v_res;
  return v_res;
end;
$$;
revoke all on function public.kennzahlen_kategorien(integer) from public, anon;
grant execute on function public.kennzahlen_kategorien(integer) to authenticated, service_role;
