-- =====================================================================
-- intern-wich-immobilien – Wiki auf Englisch (Wunsch Caleb, 02.12.2026)
--
--  * page_translations: englische Fassung einer Wiki-Seite (Titel + Text), automatisch übersetzt und gespeichert.
--    source_hash = md5(Titel + Text) der deutschen Fassung, aus der übersetzt wurde. Ändert sich die deutsche
--    Seite, gilt die Übersetzung als veraltet und wird neu erstellt; bis dahin zeigt die App Deutsch.
--  * Übersetzt wird nur Veröffentlichtes und nie aus vertraulichen Bereichen (Entscheidung 18.11.2026:
--    vertrauliche Inhalte gehen nie an einen KI-Anbieter). Tickets und Kommentare werden nicht übersetzt
--    (Entscheidung Caleb 02.12.2026). Verbindlich ist immer die deutsche Fassung.
--  * Die Übersetzung macht ein Python-Skript auf dem Server (deploy/wiki_uebersetzen.py, alle 15 Minuten):
--    wiki_translation_todo() → KI (OpenRouter EU, ohne Speicherung) → wiki_translation_save().
--    Beide Funktionen nur mit dem geheimen Schlüssel (service_role).
--  * Lesen: wer die Seite sehen darf, darf auch ihre Übersetzung sehen.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner; erst wich-dev, dann wich-prod)
-- Benötigt 0001–0050.
-- =====================================================================

create table if not exists public.page_translations (
  page_id       uuid not null references public.pages (id) on delete cascade,
  lang          text not null check (lang in ('en')),
  title         text not null check (length(title) between 1 and 300),
  content_md    text not null default '',
  source_hash   text not null,
  model         text,
  translated_at timestamptz not null default now(),
  primary key (page_id, lang)
);
alter table public.page_translations enable row level security;
drop policy if exists page_translations_read on public.page_translations;
-- die Unterabfrage auf pages unterliegt deren Regeln: sichtbar nur, wenn die Seite sichtbar ist
create policy page_translations_read on public.page_translations for select to authenticated
  using (exists (select 1 from public.pages p where p.id = page_id));
grant select on public.page_translations to authenticated;
grant all on public.page_translations to service_role;

-- Prüfsumme der deutschen Fassung
create or replace function public.page_source_hash(p_title text, p_content text)
returns text
language sql immutable set search_path = ''
as $$
  select md5(coalesce(p_title, '') || E'\n' || coalesce(p_content, ''));
$$;
grant execute on function public.page_source_hash(text, text) to authenticated, service_role;

-- Was zu übersetzen ist: veröffentlicht, nicht vertraulich, ohne oder mit veralteter Übersetzung; älteste zuerst.
-- Räumt dabei Übersetzungen weg, die nicht mehr sein dürfen (Seite vertraulich geworden oder nicht mehr veröffentlicht).
create or replace function public.wiki_translation_todo(p_lang text default 'en', p_limit int default 20)
returns table (page_id uuid, path text, title text, content_md text, source_hash text)
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.page_translations tr
   using public.pages p
   where tr.page_id = p.id
     and (p.status <> 'published' or public.page_vault_root(p.id) is not null);
  return query
    select p.id, p.path, p.title, p.content_md, public.page_source_hash(p.title, p.content_md)
      from public.pages p
      left join public.page_translations tr on tr.page_id = p.id and tr.lang = p_lang
     where p.status = 'published'
       and public.page_vault_root(p.id) is null
       and (tr.page_id is null or tr.source_hash <> public.page_source_hash(p.title, p.content_md))
     order by p.updated_at
     limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

-- Übersetzung speichern – nur, wenn die deutsche Seite sich seither nicht geändert hat
create or replace function public.wiki_translation_save(
  p_page uuid, p_lang text, p_title text, p_content text, p_source_hash text, p_model text default null)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  p public.pages;
begin
  select * into p from public.pages where id = p_page;
  if p.id is null or p.status <> 'published' or public.page_vault_root(p.id) is not null
     or public.page_source_hash(p.title, p.content_md) <> p_source_hash then
    return false;
  end if;
  insert into public.page_translations (page_id, lang, title, content_md, source_hash, model, translated_at)
  values (p_page, p_lang, left(trim(p_title), 300), coalesce(p_content, ''), p_source_hash, p_model, now())
  on conflict (page_id, lang) do update
    set title = excluded.title, content_md = excluded.content_md, source_hash = excluded.source_hash,
        model = excluded.model, translated_at = excluded.translated_at;
  return true;
end;
$$;

revoke all on function public.wiki_translation_todo(text, int) from public, anon, authenticated;
revoke all on function public.wiki_translation_save(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.wiki_translation_todo(text, int) to service_role;
grant execute on function public.wiki_translation_save(uuid, text, text, text, text, text) to service_role;
