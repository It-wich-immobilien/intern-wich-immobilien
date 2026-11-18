-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 Update 6: Bilder, PDFs, Zeichnungen
--
--  * Speicher-Ordner (Bucket) "wiki-files" in Supabase Storage, PRIVAT.
--  * Ablage: <Seiten-ID>/<Datei-ID>.<endung>
--      Bilder  .png .jpg .jpeg .webp .gif     PDFs  .pdf
--      Zeichnungen (Excalidraw)  <id>.drawing.png (Bild) + <id>.drawing.json (zum Weiterbearbeiten)
--  * Eine Datei hat GENAU den Zugriff ihrer Seite (auch vertrauliche Bereiche 🔒).
--  * Hochladen: wer die Seite sehen darf (auch für Vorschläge). Max. 10 MB.
--  * Dateien werden nie überschrieben und nicht gelöscht (Entscheidung 18.11.):
--    alte Versionen einer Seite zeigen weiter ihre Bilder.
--
-- Ausführen:  npx supabase db push --remote   (im Hauptordner)
-- Benötigt 0001–0008.
-- =====================================================================

-- 1. Bucket (privat, 10 MB, nur erlaubte Dateitypen)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wiki-files', 'wiki-files', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'application/json']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- 2. Hilfsfunktionen
-- Gültiger Dateiname? <uuid>/<uuid>[.drawing].<endung>
create or replace function public.wiki_file_name_ok(p_name text)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.drawing)?\.(png|jpg|jpeg|webp|gif|pdf|json)$';
$$;

-- Darf die angemeldete Person diese Datei sehen? = darf sie die Seite sehen?
create or replace function public.wiki_can_read_file(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_page uuid;
begin
  if not public.wiki_file_name_ok(p_name) then
    return false;
  end if;
  v_page := split_part(p_name, '/', 1)::uuid;
  return exists (select 1 from public.pages where id = v_page) and public.can_view_page(v_page);
end;
$$;

revoke execute on function public.wiki_can_read_file(text) from public, anon;
grant  execute on function public.wiki_can_read_file(text) to authenticated;


-- 3. Zugriffsregeln auf die Dateien
-- Ohne Authenticator-Code nichts (wie überall)
drop policy if exists wiki_files_mfa on storage.objects;
create policy wiki_files_mfa on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'wiki-files' or (auth.jwt() ->> 'aal') = 'aal2')
  with check (bucket_id <> 'wiki-files' or (auth.jwt() ->> 'aal') = 'aal2');

drop policy if exists wiki_files_read on storage.objects;
create policy wiki_files_read on storage.objects for select to authenticated
  using (bucket_id = 'wiki-files' and public.wiki_can_read_file(name));

drop policy if exists wiki_files_upload on storage.objects;
create policy wiki_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'wiki-files' and public.wiki_can_read_file(name));

-- Kein Überschreiben, kein Löschen (keine update/delete-Regel = nicht erlaubt)
