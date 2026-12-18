-- =====================================================================
-- intern-wich-immobilien – Anton reviews the ads and learns from feedback, WICH-7.5 (Caleb 04.12.2026)
--
--  "Training" = written lessons + good examples that Anton gets with every run (no model retraining).
--
--  * ki_ergebnis_punkte  – one row per reviewed item of a version (for Anton: one ad), written by the service
--                          deploy/ki_team_dienst.py. Lets people give feedback per ad, not only per report.
--  * ki_feedback         – the feedback on one item: richtig · teilweise · falsch, reason, correction. Admins only.
--  * ki_lehren           – lessons: standing rules for an assistant. A correction becomes a PROPOSAL; an admin
--                          confirms, edits or discards it (decision Caleb 04.12.2026). Only "aktiv" lessons go
--                          into the prompt. A lesson an admin writes himself is active at once.
--  * anton_anzeigen_start() – starts "Anzeige bewerten" (task 9) for Anton: by button (admin) or every Monday
--                          (service). The Monday run uses the admin who last pressed the button as approver.
--  * ki_assistant_settings gets Anton (switched OFF – switch him on under KI-Team → Steuerung).
--
-- Run:  npx supabase db push --remote   (first wich-dev, then wich-prod)
-- Needs 0001–0063.
-- =====================================================================

alter table public.ki_assistant_settings add column if not exists standard_freigabe uuid references public.profiles (id) on delete set null;
insert into public.ki_assistant_settings (agent) values ('anton') on conflict (agent) do nothing;

-- 1. reviewed items
create table if not exists public.ki_ergebnis_punkte (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.it_tickets (id) on delete cascade,
  version_nr  int not null,
  agent       text not null,
  ref         text not null,            -- e.g. "A3" (position in Anton's list)
  ad_id       text,                     -- Meta ad ID (for the picture and the figures)
  titel       text,
  urteil      text,                     -- laufen_lassen · aendern · ersetzen · mehr_budget · zu_frueh
  inhalt      jsonb not null default '{}'::jsonb,   -- Anton's full review of this item
  created_at  timestamptz not null default now(),
  unique (ticket_id, version_nr, ref)
);

-- 2. feedback per item (one per item; changing it overwrites)
create table if not exists public.ki_feedback (
  id          uuid primary key default gen_random_uuid(),
  punkt_id    uuid not null unique references public.ki_ergebnis_punkte (id) on delete cascade,
  agent       text not null,
  bewertung   text not null check (bewertung in ('richtig', 'teilweise', 'falsch')),
  grund       text check (length(grund) <= 2000),
  korrektur   text check (length(korrektur) <= 2000),
  created_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

-- 3. lessons
create table if not exists public.ki_lehren (
  id               bigserial primary key,
  agent            text not null,
  text             text not null check (length(trim(text)) between 5 and 1000),
  status           text not null default 'vorschlag' check (status in ('vorschlag', 'aktiv', 'aus')),
  feedback_id      uuid references public.ki_feedback (id) on delete set null,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  entschieden_von  uuid references public.profiles (id) on delete set null,
  entschieden_am   timestamptz
);
create index if not exists ki_lehren_agent_idx on public.ki_lehren (agent, status);

alter table public.ki_ergebnis_punkte enable row level security;
alter table public.ki_feedback enable row level security;
alter table public.ki_lehren enable row level security;
-- no policies: people read and write only through the functions below; the service uses the secret key
revoke all on public.ki_ergebnis_punkte, public.ki_feedback, public.ki_lehren from anon, authenticated;
grant all on public.ki_ergebnis_punkte, public.ki_feedback, public.ki_lehren to service_role;
grant usage, select on sequence public.ki_lehren_id_seq to service_role;

-- ---------------------------------------------------------------------
-- 4. feedback and lessons (admins with authenticator code)
-- ---------------------------------------------------------------------
create or replace function public.ki_feedback_set(p_punkt uuid, p_bewertung text, p_grund text default null, p_korrektur text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  p public.ki_ergebnis_punkte;
  f public.ki_feedback;
  v_korr text := nullif(trim(coalesce(p_korrektur, '')), '');
begin
  perform public.require_admin_aal2();
  select * into p from public.ki_ergebnis_punkte where id = p_punkt;
  if p.id is null or p_bewertung not in ('richtig', 'teilweise', 'falsch') then
    raise exception 'not allowed';
  end if;
  insert into public.ki_feedback (punkt_id, agent, bewertung, grund, korrektur, created_by)
  values (p_punkt, p.agent, p_bewertung, left(nullif(trim(coalesce(p_grund, '')), ''), 2000), left(v_korr, 2000), auth.uid())
  on conflict (punkt_id) do update
     set bewertung = excluded.bewertung, grund = excluded.grund, korrektur = excluded.korrektur,
         created_by = excluded.created_by, updated_at = now()
  returning * into f;
  -- a correction becomes a lesson PROPOSAL (an admin confirms it on the training page)
  if p_bewertung <> 'richtig' and v_korr is not null and length(v_korr) >= 5 then
    if exists (select 1 from public.ki_lehren where feedback_id = f.id and status = 'vorschlag') then
      update public.ki_lehren set text = left(v_korr, 1000) where feedback_id = f.id and status = 'vorschlag';
    elsif not exists (select 1 from public.ki_lehren where feedback_id = f.id) then
      insert into public.ki_lehren (agent, text, feedback_id, created_by) values (p.agent, left(v_korr, 1000), f.id, auth.uid());
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- confirm (aktiv), switch off (aus) or edit a lesson
create or replace function public.ki_lehre_set(p_id bigint, p_status text, p_text text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  if p_status not in ('vorschlag', 'aktiv', 'aus') then
    raise exception 'not allowed';
  end if;
  update public.ki_lehren
     set status = p_status,
         text = coalesce(nullif(trim(coalesce(p_text, '')), ''), text),
         entschieden_von = auth.uid(), entschieden_am = now()
   where id = p_id;
end;
$$;

-- an admin writes a lesson himself → active at once
create or replace function public.ki_lehre_neu(p_agent text, p_text text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  insert into public.ki_lehren (agent, text, status, created_by, entschieden_von, entschieden_am)
  values (p_agent, trim(p_text), 'aktiv', auth.uid(), auth.uid(), now());
end;
$$;

-- items of one ticket with their feedback (ticket page)
create or replace function public.ki_punkte_get(p_ticket uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return (select coalesce(jsonb_agg(x order by x.version_nr desc, x.ref), '[]'::jsonb) from (
    select p.id, p.version_nr, p.ref, p.ad_id, p.titel, p.urteil, p.inhalt, m.bild_pfad, m.format,
           f.bewertung, f.grund, f.korrektur,
           (select status from public.ki_lehren l where l.feedback_id = f.id order by l.id desc limit 1) as lehre_status
      from public.ki_ergebnis_punkte p
      left join public.ki_feedback f on f.punkt_id = p.id
      left join public.meta_ads m on m.ad_id = p.ad_id
     where p.ticket_id = p_ticket) x);
end;
$$;

-- training page: lessons, proposals, how often the assistant was right
create or replace function public.ki_lernen_get(p_agent text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return jsonb_build_object(
    'lehren', (select coalesce(jsonb_agg(x order by x.status, x.created_at desc), '[]'::jsonb) from (
        select l.id, l.text, l.status, l.created_at, l.entschieden_am,
               p.titel as aus_punkt, t.key as ticket_key, f.bewertung, f.grund
          from public.ki_lehren l
          left join public.ki_feedback f on f.id = l.feedback_id
          left join public.ki_ergebnis_punkte p on p.id = f.punkt_id
          left join public.it_tickets t on t.id = p.ticket_id
         where l.agent = p_agent) x),
    'statistik', (select jsonb_build_object(
        'punkte', (select count(*) from public.ki_ergebnis_punkte where agent = p_agent),
        'bewertet', count(*),
        'richtig', count(*) filter (where bewertung = 'richtig'),
        'teilweise', count(*) filter (where bewertung = 'teilweise'),
        'falsch', count(*) filter (where bewertung = 'falsch'))
      from public.ki_feedback where agent = p_agent),
    'je_urteil', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select p.urteil, count(*) as bewertet,
               count(*) filter (where f.bewertung = 'richtig') as richtig,
               count(*) filter (where f.bewertung = 'teilweise') as teilweise,
               count(*) filter (where f.bewertung = 'falsch') as falsch
          from public.ki_feedback f join public.ki_ergebnis_punkte p on p.id = f.punkt_id
         where f.agent = p_agent group by p.urteil) x),
    'letzte', (select coalesce(jsonb_agg(x order by x.updated_at desc), '[]'::jsonb) from (
        select f.updated_at, f.bewertung, f.grund, f.korrektur, p.titel, p.urteil, t.key as ticket_key
          from public.ki_feedback f
          join public.ki_ergebnis_punkte p on p.id = f.punkt_id
          join public.it_tickets t on t.id = p.ticket_id
         where f.agent = p_agent order by f.updated_at desc limit 20) x)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 5. start Anton's ad review (task 9 "Anzeige bewerten")
-- ---------------------------------------------------------------------
create or replace function public.anton_anzeigen_start()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();      -- null when the server service starts the Monday run
  v_approver uuid;
  v public.it_tickets;
begin
  if v_me is not null then
    perform public.require_admin_aal2();
    v_approver := v_me;
    update public.ki_assistant_settings set standard_freigabe = v_me where agent = 'anton';
  else
    select standard_freigabe into v_approver from public.ki_assistant_settings where agent = 'anton';
    if v_approver is null then
      raise exception 'Noch niemand hat Anton per Knopf gestartet – keine Freigabe bekannt.';
    end if;
  end if;
  -- one open review at a time: return the open one instead of starting a second
  select * into v from public.it_tickets
   where team_task = 9 and route_writer = 'anton' and deleted_at is null
     and route_step in ('ki', 'pruefung', 'freigabe')
   order by created_at desc limit 1;
  if v.id is not null then
    return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', true);
  end if;

  insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by,
                                 team_task, route_step, route_writer, route_checker, route_approver, route_details, status)
  values ('AUF', 'Anton: Anzeigen bewerten (KW ' || to_char(now() at time zone 'Europe/Berlin', 'IW/IYYY') || ')',
          '', 'normal', v_approver, v_approver, v_me,
          9, 'ki', 'anton', null, v_approver,
          jsonb_build_object('auftrag', 'Bewerte die Anzeigen aus den Daten (Zahlen, Bild, Text) und schlage je Anzeige genau eine Änderung vor.',
                             'gestartet', case when v_me is null then 'automatisch (Montag)' else 'per Knopf' end),
          'in_arbeit')
  returning * into v;
  insert into public.it_ticket_events (ticket_id, actor, kind, new_value)
  values (v.id, v_me, 'created', v_approver::text), (v.id, v_me, 'route_step', 'ki');
  perform public.it_participants_add(v.id, array[v_approver], v_approver);
  return jsonb_build_object('id', v.id, 'key', v.key, 'schon_offen', false);
end;
$$;

revoke all on function public.ki_feedback_set(uuid, text, text, text), public.ki_lehre_set(bigint, text, text),
  public.ki_lehre_neu(text, text), public.ki_punkte_get(uuid), public.ki_lernen_get(text),
  public.anton_anzeigen_start() from public, anon;
grant execute on function public.ki_feedback_set(uuid, text, text, text), public.ki_lehre_set(bigint, text, text),
  public.ki_lehre_neu(text, text), public.ki_punkte_get(uuid), public.ki_lernen_get(text),
  public.anton_anzeigen_start() to authenticated, service_role;
