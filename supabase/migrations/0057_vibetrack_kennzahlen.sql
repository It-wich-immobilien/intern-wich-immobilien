-- =====================================================================
-- intern-wich-immobilien – VibeTrack leads for Anton (KI), WICH-7.5 (decision Caleb + Niclas, 03.12.2026)
--
--  * VibeTrack = leads (first contact). Meta = which ads (0056). Acquiza = what happens after (later).
--  * vibetrack_triggers     – the events VibeTrack tracks, each in a group:
--        verkaeufer   seller leads (main KPI)            kaeufer      buyer / investor leads
--        recruiting   job applications (never mixed)      seitenbesuch page visits = funnel steps, not leads
--        sonstiges    new events until someone sorts them
--    ist_ziel = the event counts as a finished result of its group (e.g. "Bewerbung abgeschickt", not "gestartet").
--    Groups can be changed in the table at any time; the fetch job never overwrites them.
--  * vibetrack_conversions  – one row per conversion: time, event, source/campaign (UTM) and the Meta
--    campaign / ad set / ad ID (VibeTrack fields vt.*), last touch and first touch.
--    NO contact data: no name, e-mail or phone. Only an e-mail fingerprint (SHA-256 with a secret salt from the
--    server .env) so a lead can later be matched with Acquiza; it cannot be turned back into the e-mail.
--    Page addresses are stored without query string (that is where forms sometimes put personal data).
--  * Filled only by the server job deploy/kennzahlen_vibetrack.py (secret key). Read: admins only.
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0056.
-- =====================================================================

create table if not exists public.vibetrack_triggers (
  id          text primary key,
  name        text not null,
  gruppe      text not null default 'sonstiges'
              check (gruppe in ('verkaeufer', 'kaeufer', 'recruiting', 'seitenbesuch', 'sonstiges')),
  ist_ziel    boolean not null default false,
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

-- start values: the 14 events seen on 03.12.2026 (proposal Claude, confirmed by Caleb)
insert into public.vibetrack_triggers (id, name, gruppe, ist_ziel) values
  ('cmknzn9w8006ism01nw7naoog', 'Erstgespräch gebucht',                      'verkaeufer',   true),
  ('cmu9hsolg0f8nuu01w9u3ay5z', 'Erbschaft-Anfrage',                         'verkaeufer',   true),
  ('cms26jq500023sk017th435qf', 'Tippgeber-Lead',                            'verkaeufer',   true),
  ('cmu5jx2570015qg01akm5w4bp', 'Vereins-Tipp',                              'verkaeufer',   true),
  ('cmknzpdif006osm01m4rnqr23', 'Expose angefragt',                          'kaeufer',      true),
  ('cmsht06uo012bsn01149a1qdk', 'Lead - Suchauftrag',                        'kaeufer',      true),
  ('cmsht1fc0012nsn013a98uvu5', 'Lead - Investor',                           'kaeufer',      true),
  ('cmufv7qt2075zv60176qgdjdn', 'OFI Ankaufsanfrage',                        'kaeufer',      true),
  ('cmrhuj2an006nv101pqw71mky', 'Bewerbung abgeschickt',                     'recruiting',   true),
  ('cmtr8na3301hapt01fhv6su29', 'Bewerbung gestartet',                       'recruiting',   false),
  ('cms1t4brx00m6u301yrcaf0wd', 'Makler-Seite besucht',                      'seitenbesuch', false),
  ('cmknzklao006csm0178ubmxxn', 'Erstgespräch-Seite aufgerufen (kein Klick)', 'seitenbesuch', false),
  ('cms1rjiyc00kcu301763obwdm', 'Preisseite besucht',                        'seitenbesuch', false),
  ('cms4b2ti501l4t401aeo7ahz6', 'Online-Bewertung besucht',                  'seitenbesuch', false)
on conflict (id) do nothing;

create table if not exists public.vibetrack_conversions (
  id                      text primary key,
  ts                      timestamptz not null,
  trigger_id              text,
  event_name              text,
  value                   numeric(12, 2),
  currency                text,
  -- last touch (what VibeTrack reports as "utm" / "vt")
  utm_source              text,
  utm_medium              text,
  utm_campaign            text,
  utm_term                text,
  utm_content             text,
  meta_campaign_id        text,
  meta_adset_id           text,
  meta_ad_id              text,
  -- first touch
  first_utm_source        text,
  first_utm_campaign      text,
  first_meta_campaign_id  text,
  first_meta_ad_id        text,
  -- pages without query string
  source_page             text,
  trigger_page            text,
  email_hash              text,     -- SHA-256 fingerprint for matching with Acquiza; never the e-mail
  fetched_at              timestamptz not null default now()
);
create index if not exists vibetrack_conversions_ts on public.vibetrack_conversions (ts);
create index if not exists vibetrack_conversions_ad on public.vibetrack_conversions (meta_ad_id);
create index if not exists vibetrack_conversions_trigger on public.vibetrack_conversions (trigger_id, ts);

alter table public.vibetrack_triggers enable row level security;
alter table public.vibetrack_conversions enable row level security;

drop policy if exists vibetrack_triggers_admin_read on public.vibetrack_triggers;
create policy vibetrack_triggers_admin_read on public.vibetrack_triggers for select to authenticated using (public.is_admin());
drop policy if exists vibetrack_conversions_admin_read on public.vibetrack_conversions;
create policy vibetrack_conversions_admin_read on public.vibetrack_conversions for select to authenticated using (public.is_admin());

revoke all on public.vibetrack_triggers, public.vibetrack_conversions from anon;
revoke insert, update, delete on public.vibetrack_triggers, public.vibetrack_conversions from authenticated;
grant select on public.vibetrack_triggers, public.vibetrack_conversions to authenticated;
grant all on public.vibetrack_triggers, public.vibetrack_conversions to service_role;
