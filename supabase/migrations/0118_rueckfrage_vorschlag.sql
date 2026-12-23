-- 0118 – WICH-26.1: Rückfrage von IT & KI wie 1-09 (Niclas E-Mail 13, Punkt 2)
-- Kurze Überschrift mit höchstens einer Frage, der Vorschlag steht als Angabe „Vorschlag“, kurze Antwort-Knöpfe.
-- Olivia (KI) macht aus dem getippten Text Frage, Vorschlag und Antworten; der Vorschlag wird hier gespeichert.
alter table public.ticket_questions add column if not exists followup_suggestion text;

-- eine neue Rückfrage (oder ihre Antwort) nimmt den alten Vorschlag mit weg
create or replace function public.question_followup_suggestion_reset()
returns trigger
language plpgsql
as $$
begin
  if (new.followup_at is distinct from old.followup_at or new.followup_text is distinct from old.followup_text)
     and new.followup_suggestion is not distinct from old.followup_suggestion then
    new.followup_suggestion := null;
  end if;
  return new;
end;
$$;
drop trigger if exists question_followup_suggestion_reset on public.ticket_questions;
create trigger question_followup_suggestion_reset before update on public.ticket_questions
  for each row execute function public.question_followup_suggestion_reset();

create or replace function public.question_followup_suggest(p_question uuid, p_text text, p_as uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_who uuid := public.it_actor(p_as);
begin
  update public.ticket_questions
     set followup_suggestion = nullif(left(trim(coalesce(p_text, '')), 300), '')
   where id = p_question and followup_at is not null and followup_by = v_who;
end;
$$;
revoke all on function public.question_followup_suggest(uuid, text, uuid) from public, anon;
grant execute on function public.question_followup_suggest(uuid, text, uuid) to authenticated, service_role;
