-- =====================================================================
-- intern-wich-immobilien – Anton cards: a second step for rule violations, WICH-7.9 (Caleb 14.12.2026)
--
--  A card can need two separate things: the change for the figures (0094) and – in "Hinweis" – real rule
--  violations in picture or text. Until now "Umsetzen" acted only on the change, so the note was lost.
--  Now each card can start both, each once:
--    art 'aenderung' = the change for the figures (as in 0094)
--    art 'regeln'    = "Regeln korrigieren": Theo, task 1, ONLY the violations in the note – everything else
--                      in the ad stays as it is; Paula checks, the approver of Anton's review approves.
--
-- Run:  npx supabase db push --remote   (dev first; prod at go-live)
-- Needs 0001–0094.
-- =====================================================================

alter table public.ki_umsetzung add column if not exists art text not null default 'aenderung'
  check (art in ('aenderung', 'regeln'));
alter table public.ki_umsetzung drop constraint if exists ki_umsetzung_punkt_id_key;
alter table public.ki_umsetzung drop constraint if exists ki_umsetzung_punkt_art_key;
alter table public.ki_umsetzung add constraint ki_umsetzung_punkt_art_key unique (punkt_id, art);
alter table public.ki_umsetzung drop constraint if exists ki_umsetzung_aktion_check;
alter table public.ki_umsetzung add constraint ki_umsetzung_aktion_check check (aktion in (
  'text', 'varianten', 'seite', 'bild', 'video', 'budget', 'pausieren', 'einschalten', 'umschichten', 'regeln'));

-- ---------------------------------------------------------------------
-- "Regeln korrigieren" on one card → Theo fixes only the violations
-- ---------------------------------------------------------------------
create or replace function public.anton_regeln_korrigieren(p_punkt uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me     uuid := auth.uid();
  p        public.ki_ergebnis_punkte;
  v_review public.it_tickets;
  v_ad     public.meta_ads;
  v_note   text;
  v_name   text;
  v_res    jsonb;
  v_key    text;
begin
  perform public.require_admin_aal2();
  select * into p from public.ki_ergebnis_punkte where id = p_punkt;
  if p.id is null or p.agent <> 'anton' then
    raise exception 'not found';
  end if;
  select t.key into v_key from public.ki_umsetzung u join public.it_tickets t on t.id = u.ticket_id
   where u.punkt_id = p.id and u.art = 'regeln';
  if v_key is not null then
    return jsonb_build_object('key', v_key, 'schon', true);
  end if;
  v_note := nullif(btrim(coalesce(p.inhalt ->> 'hinweis', '')), '');
  if v_note is null then
    raise exception 'missing fields';
  end if;

  select * into v_review from public.it_tickets where id = p.ticket_id;
  select * into v_ad from public.meta_ads where ad_id = p.ad_id;
  v_name := coalesce(nullif(v_ad.ad_name, ''), p.titel, p.ad_id);

  v_res := public.ki_task_start(1, left('Anzeigentext schreiben – Regeln korrigieren: ' || v_name, 200),
    jsonb_strip_nulls(jsonb_build_object(
      'Auftrag (angenommen aus Antons Bewertung)',
        'Korrigiere NUR diese Regelverstöße und ändere sonst nichts an der Anzeige: ' || v_note
        || ' – Ist ein Punkt in Wahrheit kein Verstoß (z. B. ein freigegebener Beleg), lass ihn stehen und sag es.',
      'Anzeige', v_name || ' (' || coalesce(p.ad_id, '–') || ')',
      'Kampagne', v_ad.campaign_name,
      'Kategorie', p.inhalt ->> 'gruppe',
      'Was Anton am Bild sieht', p.inhalt ->> 'bild',
      'Bisherige Überschrift', nullif(v_ad.title, ''),
      'Bisheriger Text', left(nullif(v_ad.body, ''), 3000))),
    'theo', 'paula', null, null, coalesce(v_review.route_approver, v_me), null);

  insert into public.ki_umsetzung (punkt_id, ad_id, aktion, art, ticket_id, created_by)
  values (p.id, p.ad_id, 'regeln', 'regeln', (v_res ->> 'id')::uuid, v_me);
  perform public.it_log('ticket_task', (v_res ->> 'id')::uuid, v_me,
                        jsonb_build_object('anton_karte', p.ref, 'aktion', 'regeln', 'bewertung', v_review.key));
  return jsonb_build_object('key', v_res ->> 'key', 'schon', false);
end;
$$;
revoke all on function public.anton_regeln_korrigieren(uuid) from public, anon;
grant execute on function public.anton_regeln_korrigieren(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 0094's function: "already started" looks only at its own kind (art 'aenderung')
-- ---------------------------------------------------------------------
-- (from 0094; only the "already started" check changed)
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
  select * into v_done from public.ki_umsetzung where punkt_id = p.id and art = 'aenderung';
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
-- cards with both steps (from 0094)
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
           r.key as regeln_key, r.status as regeln_status,
           coalesce((select enabled from public.ki_assistant_settings where agent = 'greta'), false) as greta_an
      from public.ki_ergebnis_punkte p
      left join public.ki_feedback f on f.punkt_id = p.id
      left join public.meta_ads m on m.ad_id = p.ad_id
      left join public.ki_umsetzung u on u.punkt_id = p.id and u.art = 'aenderung'
      left join public.it_tickets t on t.id = u.ticket_id
      left join public.ki_umsetzung ur on ur.punkt_id = p.id and ur.art = 'regeln'
      left join public.it_tickets r on r.id = ur.ticket_id
     where p.ticket_id = p_ticket) x);
end;
$$;

notify pgrst, 'reload schema';
