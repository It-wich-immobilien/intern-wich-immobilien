-- 0116 – WICH-26.1: Monatsgrenze zählt nur, was IT & KI allein entschieden hat (Caleb 23.12.2026)
-- Regel „Bis 50 € je Kauf entscheidet IT & KI selbst, höchstens 200 € im Monat“ (1-22) und Geld (1-24, „IT & KI allein … von 200 €“).
-- Vorher zählte purchases_month_total auch Käufe mit Ja der Geschäftsführung. Darum wurde ein Adapter für 48 €
-- zur Frage, obwohl „IT & KI allein“ unter 200 € lag. Jetzt wie die Geld-Seite: nur decided = 'selbst';
-- Monatliches zählt in jedem Monat von Beginn bis zur Kündigung.
create or replace function public.purchases_month_total(p_user uuid, p_at timestamptz default now())
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount), 0)
    from public.it_purchases
   where created_by = p_user and decided = 'selbst'
     and status in ('genehmigt', 'gebucht', 'rueckgaengig', 'gekuendigt', 'bleibt')
     and (
       (not recurring and date_trunc('month', created_at at time zone 'Europe/Berlin') = date_trunc('month', p_at at time zone 'Europe/Berlin'))
       or (recurring
           and date_trunc('month', created_at at time zone 'Europe/Berlin') <= date_trunc('month', p_at at time zone 'Europe/Berlin')
           and (ends_on is null or date_trunc('month', ends_on) >= date_trunc('month', p_at at time zone 'Europe/Berlin')))
     );
$$;
