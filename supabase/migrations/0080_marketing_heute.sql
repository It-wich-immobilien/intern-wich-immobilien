-- 0080 Marketing "Heute" (WICH-7.8, after Niclas's Fassung 6, page "Heute").
--
-- What the page needs from the database, besides what already exists (tickets, suggestions, targets):
--   1. marketing_hebel: a fixed impact level (3 big, 2 medium, 1 small) and a duration in minutes per KIND of task.
--      Nothing is calculated. The values are Niclas's proposal from Fassung 6 (app.js, VORSCHLAG / HARTEN), mapped
--      onto the kinds of task Wich Intern really has. Admins change them on the page ("Hebel und Dauer anpassen").
--   2. marketing_heute_basis(): impact table, how many of my marketing tasks I finished today (the ring), and my open
--      human tasks that came from "Vorschläge aus den Zahlen" (AUF tickets started from a suggestion).
--   3. marketing_hebel_set(): change one kind, or reset all to Niclas's proposal (admins only).
-- No customer data. Only the logged-in person's own tasks.

create table if not exists public.marketing_hebel (
  art               text primary key,
  stufe             smallint not null check (stufe between 1 and 3),
  minuten           smallint not null check (minuten in (1, 2, 3, 5, 10, 15, 20, 30, 45, 60)),
  vorschlag_stufe   smallint not null check (vorschlag_stufe between 1 and 3),
  vorschlag_minuten smallint not null,
  sort              smallint not null default 0,
  geaendert_von     uuid references auth.users (id) on delete set null,
  geaendert_am      timestamptz
);
alter table public.marketing_hebel enable row level security;
revoke all on table public.marketing_hebel from anon, authenticated;
grant all on table public.marketing_hebel to service_role;

-- Niclas's proposal (Fassung 6). In brackets: the name in Fassung 6 the value comes from.
insert into public.marketing_hebel (art, stufe, minuten, vorschlag_stufe, vorschlag_minuten, sort) values
  ('antwort',      3,  1, 3,  1, 1),  -- Frage eines KI-Assistenten beantworten
  ('freigabe',     3,  3, 3,  3, 2),  -- Text freigeben / Anzeige freigeben
  ('entscheidung', 3,  3, 3,  3, 3),  -- Entscheiden
  ('umsetzen',     3, 10, 3, 10, 4),  -- Im Werbekonto umsetzen
  ('bericht',      2,  5, 2,  5, 5),  -- Antons Anzeigen-Bewertung freigeben (Sonstige Freigabe 2, Bericht lesen 5 Min.)
  ('aufgabe',      2, 10, 2, 10, 6),  -- Sonstige Erledigung (Aufgabe aus einem Vorschlag)
  ('zuordnen',     2,  5, 2,  5, 7),  -- Sonstiger Hinweis aus der Software (Kategorie / Landkreis zuordnen)
  ('luecke',       3, 15, 3, 15, 8)   -- Technik-Meldung beheben (Daten fehlen) – always shown at the top in red
on conflict (art) do nothing;

-- Basis for the page: impact table, done today, my open tasks from suggestions.
create or replace function public.marketing_heute_basis()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me    uuid := auth.uid();
  v_start timestamptz := (date_trunc('day', now() at time zone 'Europe/Berlin')) at time zone 'Europe/Berlin';
  v_hebel jsonb;
  v_done  int;
  v_tasks jsonb;
begin
  if v_me is null then
    raise exception 'not_allowed';
  end if;

  select coalesce(jsonb_object_agg(h.art, jsonb_build_object(
           'stufe', h.stufe, 'minuten', h.minuten, 'vs', h.vorschlag_stufe, 'vm', h.vorschlag_minuten, 'sort', h.sort,
           'geaendert_am', h.geaendert_am)), '{}'::jsonb)
    into v_hebel
    from public.marketing_hebel h;

  -- done today: marketing tickets where I moved the step (approve, change request, done), answered a question,
  -- or closed a task from a suggestion. Counted once per ticket.
  select count(distinct e.ticket_id)
    into v_done
    from public.it_ticket_events e
    join public.it_tickets t on t.id = e.ticket_id
   where e.actor = v_me
     and e.at >= v_start
     and (e.kind in ('route_step', 'route_answer') or (e.kind = 'status' and e.new_value = 'erledigt'))
     and (t.team_task is not null
          or t.key in (select s.ticket_key from public.kennzahlen_vorschlag_status s where s.ticket_key is not null));

  -- my open human tasks that were started from a suggestion
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id, 'key', t.key, 'title', t.title, 'due_date', t.due_date, 'status', t.status,
           'priority', t.priority, 'updated_at', t.updated_at, 'vorschlag', s.id)
           order by t.due_date nulls last, t.updated_at), '[]'::jsonb)
    into v_tasks
    from public.it_tickets t
    join public.kennzahlen_vorschlag_status s on s.ticket_key = t.key
   where t.assignee = v_me
     and t.team_task is null
     and t.deleted_at is null
     and t.status <> 'erledigt';

  return jsonb_build_object('hebel', v_hebel, 'erledigt_heute', v_done, 'aufgaben', v_tasks);
end;
$$;
revoke all on function public.marketing_heute_basis() from public, anon;
grant execute on function public.marketing_heute_basis() to authenticated, service_role;

-- Change the impact level and duration of one kind of task; p_art = '-' resets all to Niclas's proposal.
create or replace function public.marketing_hebel_set(p_art text, p_stufe int default null, p_minuten int default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not_allowed';
  end if;
  if p_art = '-' then
    update public.marketing_hebel
       set stufe = vorschlag_stufe, minuten = vorschlag_minuten, geaendert_von = auth.uid(), geaendert_am = now();
    return;
  end if;
  if p_stufe is null or p_stufe not between 1 and 3 or p_minuten is null or p_minuten not in (1, 2, 3, 5, 10, 15, 20, 30, 45, 60) then
    raise exception 'invalid';
  end if;
  update public.marketing_hebel
     set stufe = p_stufe, minuten = p_minuten, geaendert_von = auth.uid(), geaendert_am = now()
   where art = p_art
     and (stufe, minuten) is distinct from (p_stufe::smallint, p_minuten::smallint);
end;
$$;
revoke all on function public.marketing_hebel_set(text, int, int) from public, anon;
grant execute on function public.marketing_hebel_set(text, int, int) to authenticated, service_role;

notify pgrst, 'reload schema';
