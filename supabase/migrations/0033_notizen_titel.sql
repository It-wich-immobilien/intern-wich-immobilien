-- 0033 – Meine Notizen: optionaler Titel (fett über dem Text)
alter table public.user_notes add column if not exists title text;
alter table public.user_notes drop constraint if exists user_notes_title_check;
alter table public.user_notes add constraint user_notes_title_check check (title is null or char_length(title) <= 120);
