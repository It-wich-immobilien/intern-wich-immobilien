-- 0032 – Meine Notizen als Haftnotizen: Farbe pro Notiz
-- gelb (Standard), gruen, blau, rosa, rot (= wichtig, steht oben).
-- „Erledigt“ gibt es nicht mehr – Notizen werden gelöscht. Bisher abgehakte Notizen werden wieder sichtbar.
alter table public.user_notes add column if not exists color text not null default 'gelb';
alter table public.user_notes drop constraint if exists user_notes_color_check;
alter table public.user_notes add constraint user_notes_color_check check (color in ('gelb', 'gruen', 'blau', 'rosa', 'rot'));
update public.user_notes set done_at = null where done_at is not null;
