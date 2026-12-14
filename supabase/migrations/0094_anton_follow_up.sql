-- =====================================================================
-- intern-wich-immobilien – Anton: accepted suggestions are passed on automatically, WICH-7.9 (Caleb 14.12.2026)
--
--  "Anton does not only show that something is wrong – when we accept, it goes on to do it, or passes it to
--   the right agent, and if it is not an agent task it creates a ticket for the right person."
--
--  One click per card ("Umsetzen", admins only) starts the next step right away (Caleb: "right after each accept"):
--    text       → Theo, task 1 (ad text)          → Paula checks → approval
--    varianten  → Theo, task 1 (variants of a winner)
--    seite      → Theo, task 21 (landing page text; task 29 has no Fachwissen page yet)
--    bild       → Greta, task 3 – only while Greta is switched on; otherwise a ticket for a person
--    video      → ticket for a person (Carla only prepares subtitles so far)
--    budget · pausieren · einschalten · umschichten → ticket for a person
--  No assistant changes anything in the ad account (KS 14, ME 1); money and the account stay with people.
--  Person tickets go to whoever approves Anton's review (route_approver); they can reassign them as usual.
--  They are NOT sub-tasks of Anton's ticket: a sub-task would keep the review open, and the Monday run only
--  starts when no review is open (0066).
--
--  ki_umsetzung remembers per card what was started (once per card), so the card links to it and Anton can
--  look at it the following Monday (before/after, computed in anton_anzeigen.py).
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0093.
-- =====================================================================

create table if not exists public.ki_umsetzung (
  id          uuid primary key default gen_random_uuid(),
  punkt_id    uuid not null unique references public.ki_ergebnis_punkte (id) on delete cascade,
  ad_id       text,
  aktion      text not null check (aktion in ('text', 'varianten', 'seite', 'bild', 'video',
                                              'budget', 'pausieren', 'einschalten', 'umschichten')),
  ticket_id   uuid references public.it_tickets (id) on delete set null,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists ki_umsetzung_ad_idx on public.ki_umsetzung (ad_id, created_at desc);
alter table public.ki_umsetzung enable row level security;
-- no policies: read and written only through the functions below; the service reads with the secret key
revoke all on public.ki_umsetzung from anon, authenticated;
grant all on public.ki_umsetzung to service_role;

-- ---------------------------------------------------------------------
-- one card → the next step
-- ---------------------------------------------------------------------
create or replace function public.anton_punkt_umsetzen(p_punkt uuid, p_aktion text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me       uuid := auth.uid();
  p          public.ki_ergebnis_punkte;
  v_review   public.it_tickets;
  v_ad       public.meta_ads;
  v_done     public.ki_umsetzung;
  v_approver uuid;
  v_change   text;
  v_name     text;
  v_greta    boolean;
  v_task     int;
  v_details  jsonb;
  v_title    text;
  v_res      jsonb;
  v_id       uuid;
  v_key      text;
begin
  perform public.require_admin_aal2();
  if p_aktion not in ('text', 'varianten', 'seite', 'bild', 'video', 'budget', 'pausieren', 'einschalten', 'umschichten') then
    raise exception 'missing fields';
  end if;
  select * into p from public.ki_ergebnis_punkte where id = p_punkt;
  if p.id is null or p.agent <> 'anton' then
    raise exception 'not found';
  end if;

  -- once per card: a second click shows what was started the first time
  select * into v_done from public.ki_umsetzung where punkt_id = p.id;
  if v_done.id is not null then
    return jsonb_build_object('key', (select key from public.it_tickets where id = v_done.ticket_id), 'schon', true);
  end if;

  select * into v_review from public.it_tickets where id = p.ticket_id;
  select * into v_ad from public.meta_ads where ad_id = p.ad_id;
  v_approver := coalesce(v_review.route_approver, v_me);
  v_change := nullif(btrim(coalesce(p.inhalt ->> 'aenderung', '')), '');
  if v_change is null or lower(v_change) = 'keine' then
    raise exception 'missing fields';
  end if;
  v_name := coalesce(nullif(v_ad.ad_name, ''), p.titel, p.ad_id);
  select coalesce(enabled, false) into v_greta from public.ki_assistant_settings where agent = 'greta';

  v_task := case
              when p_aktion in ('text', 'varianten') then 1
              when p_aktion = 'seite' then 21
              when p_aktion = 'bild' and coalesce(v_greta, false) then 3
              else null
            end;

  if v_task is not null then
    -- an AI task: the facts go into the details, which the assistant reads as its brief
    v_details := jsonb_strip_nulls(jsonb_build_object(
      'Auftrag (angenommen aus Antons Bewertung)',
        case p_aktion
          when 'varianten' then 'Schreibe neue Anzeigen nach dem Muster dieser erfolgreichen Anzeige: ' || v_change
          else v_change
        end,
      'Anzeige', v_name || ' (' || coalesce(p.ad_id, '–') || ')',
      'Kampagne', v_ad.campaign_name,
      'Kategorie', p.inhalt ->> 'gruppe',
      'Wofür', case when p.inhalt ->> 'gruppe' = 'retargeting' then 'Retargeting' else 'Erstkontakt' end,
      'Zahlen (Anton)', p.inhalt ->> 'zahlen',
      'Was Anton am Text sieht', case when p_aktion in ('text', 'varianten') then p.inhalt ->> 'text' end,
      'Was Anton am Bild sieht', case when p_aktion = 'bild' then p.inhalt ->> 'bild' end,
      'Bisherige Überschrift', nullif(v_ad.title, ''),
      'Bisheriger Text', left(nullif(v_ad.body, ''), 3000),
      'Zielseite', case when p_aktion = 'seite' then nullif(v_ad.link_url, '') end,
      'Hinweis von Anton', nullif(p.inhalt ->> 'hinweis', '')));
    v_title := case p_aktion
                 when 'text' then 'Anzeigentext schreiben – nach Anton: ' || v_name
                 when 'varianten' then 'Anzeigentext schreiben – Varianten nach Gewinner: ' || v_name
                 when 'seite' then 'Landingpage-Text schreiben – Seite zur Anzeige: ' || v_name
                 else 'Anzeigenmotiv planen – nach Anton: ' || v_name
               end;
    v_res := public.ki_task_start(v_task, left(v_title, 200), v_details,
                                  case when v_task = 3 then 'greta' else 'theo' end, 'paula', null,
                                  null, v_approver, null);
    v_id := (v_res ->> 'id')::uuid;
    v_key := v_res ->> 'key';
  else
    -- a person's task: what to do, exactly, and why (the AI never touches the ad account)
    v_title := case p_aktion
                 when 'budget' then 'Meta: Budget erhöhen – '
                 when 'pausieren' then 'Meta: Anzeige pausieren – '
                 when 'einschalten' then 'Meta: Anzeige wieder einschalten – '
                 when 'umschichten' then 'Meta: Budget umschichten – '
                 when 'video' then 'Video ändern – '
                 else 'Bild ändern – '
               end || v_name;
    insert into public.it_tickets (series, title, description, priority, reporter, assignee, created_by, status)
    values ('AUF', left(v_title, 200),
            'Angenommen aus Antons Bewertung ' || coalesce(v_review.key, '') || ' (Karte ' || p.ref || ').' || E'\n\n'
            || '**Was zu tun ist:** ' || v_change || E'\n\n'
            || '**Anzeige:** ' || v_name || ' (' || coalesce(p.ad_id, '–') || ')'
            || coalesce(E'\n' || '**Kampagne:** ' || v_ad.campaign_name, '') || E'\n'
            || coalesce('**Zahlen:** ' || (p.inhalt ->> 'zahlen') || E'\n', '')
            || coalesce('**Antons Urteil:** ' || case p.urteil when 'mehr_budget' then 'Mehr Budget' when 'einschalten' then 'Wieder einschalten'
                                                  when 'aendern' then 'Ändern' when 'ersetzen' then 'Ersetzen'
                                                  when 'laufen_lassen' then 'Laufen lassen' when 'zu_frueh' then 'Zu früh für ein Urteil'
                                                  else p.urteil end || E'\n', '')
            || E'\n' || case when p_aktion in ('budget', 'pausieren', 'einschalten', 'umschichten')
                          then 'Im Werbeanzeigenmanager ändert das ein Mensch (KS 13–14): Budget immer über eine Kopie erhöhen, das Original bleibt als Vergleich (AB 9). Danach hier kurz notieren, was geändert wurde, und auf „Erledigt“ setzen.'
                          else 'Nach der Änderung hier kurz notieren, was geändert wurde, und auf „Erledigt“ setzen.'
                        end,
            'normal', v_me, v_approver, v_me, 'neu')
    returning id, key into v_id, v_key;
    insert into public.it_ticket_events (ticket_id, actor, kind, new_value) values (v_id, v_me, 'created', v_approver::text);
    perform public.it_participants_add(v_id, array[v_approver], v_me);
    if v_approver <> v_me then
      perform public.notify_ticket(array[v_approver], 'task_new', v_id, v_me);
    end if;
  end if;

  insert into public.ki_umsetzung (punkt_id, ad_id, aktion, ticket_id, created_by)
  values (p.id, p.ad_id, p_aktion, v_id, v_me);
  perform public.it_log('ticket_task', v_id, v_me, jsonb_build_object('anton_karte', p.ref, 'aktion', p_aktion,
                                                                       'bewertung', v_review.key));
  return jsonb_build_object('key', v_key, 'schon', false, 'ki', v_task is not null);
end;
$$;
revoke all on function public.anton_punkt_umsetzen(uuid, text) from public, anon;
grant execute on function public.anton_punkt_umsetzen(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- cards of one review, now with what was started (from 0064)
-- ---------------------------------------------------------------------
create or replace function public.ki_punkte_get(p_ticket uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.require_admin_aal2();
  return (select coalesce(jsonb_agg(x order by x.version_nr desc, x.ref), '[]'::jsonb) from (
    select p.id, p.version_nr, p.ref, p.ad_id, p.titel, p.urteil, p.inhalt, m.bild_pfad, m.format,
           f.bewertung, f.grund, f.korrektur,
           (select status from public.ki_lehren l where l.feedback_id = f.id order by l.id desc limit 1) as lehre_status,
           u.aktion as umsetzung_aktion, t.key as umsetzung_key, t.status as umsetzung_status,
           coalesce((select enabled from public.ki_assistant_settings where agent = 'greta'), false) as greta_an
      from public.ki_ergebnis_punkte p
      left join public.ki_feedback f on f.punkt_id = p.id
      left join public.meta_ads m on m.ad_id = p.ad_id
      left join public.ki_umsetzung u on u.punkt_id = p.id
      left join public.it_tickets t on t.id = u.ticket_id
     where p.ticket_id = p_ticket) x);
end;
$$;

notify pgrst, 'reload schema';
