-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 (Update 3): Wiki-Struktur nach Organigramm
-- * New roles for the departments (Marketing, Akquise, Finanzen, Personal, Business Development)
-- * New top-level sections + role pages as fill-in templates
-- * Technical documentation moves under Business Development → Entwicklung / IT & Infrastruktur
--   (addresses of existing pages stay the same, so no link breaks)
-- * Start page becomes the company wiki home (only if nobody has edited it yet)
-- Safe to run again.
--
-- How to run: Supabase (wich-dev) → SQL Editor → paste everything → Run. Requires 0001–0005.
-- =====================================================================

-- 1. Roles for the departments
insert into public.roles (key, label, description) values
  ('marketing', 'Marketing',            'Performance Marketing, Foto/Video, Social + Content'),
  ('akquise',   'Akquise',              'Akquisiteure und Setter'),
  ('finance',   'Finanzen',             'Buchhaltung und Controlling'),
  ('hr',        'Personal',             'Recruiting, Lohn und Abrechnung'),
  ('bizdev',    'Business Development', 'Entwicklung, IT und Infrastruktur')
on conflict (key) do nothing;
update public.roles set label = 'Verkauf',      description = 'Verkaufsmakler'           where key = 'sales';
update public.roles set label = 'Organisation', description = 'Backoffice und Organisation' where key = 'office';

-- 2. Technical start page keeps the current start content (before the start page changes)
insert into public.pages (id, parent_id, path, title, content_md, status, position)
select '7ea1680c-32c3-5202-acb5-7cf8b6ebcf35', null, 'business-development/entwicklung/wich-intern',
       'Wich Intern – Technische Dokumentation', p.content_md, 'published', 0
from public.pages p where p.path = 'start'
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('361bcc75-4d68-57b8-9910-3da2b26e1694', null, 'allgemein', $wiki$Allgemein$wiki$, $wiki$Wissen für **alle** Mitarbeitenden – unabhängig vom Bereich.

## Seiten
- [Wiki benutzen: Lesen, Bearbeiten, Vorschlagen](/wiki/ueberblick/wiki-benutzen)
- Onboarding für neue Kolleg:innen *(folgt)*
- Unternehmen, Werte, Ansprechpartner *(folgt)*
$wiki$, 'published', 1)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('e9593e7f-f4b6-5758-8cd3-baf738293925', null, 'geschaeftsfuehrung', $wiki$Geschäftsführung$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- …

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| onOffice | CRM, Übersicht über Objekte und Kunden |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 2)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('f017c12e-5fc6-56e9-b03c-15031e8a8755', null, 'business-development', $wiki$Business Development$wiki$, $wiki$**Business Development** treibt Digitalisierung, Automatisierung und KI im Unternehmen voran und betreut die IT.

## Unterseiten
- [Entwicklung](/wiki/business-development/entwicklung) – die interne Plattform **Wich Intern** und ihre technische Dokumentation
- [IT & Infrastruktur](/wiki/business-development/it-infrastruktur) – Konten, Dienste, E-Mail-Versand, Admin-Anleitungen

## Ansprechpartner
| Rolle | Person |
|---|---|
| IT / Digitalisierung & KI | Caleb James |
$wiki$, 'published', 3)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('4767d93b-8e5d-5069-8a98-6090dd8c6e84', 'f017c12e-5fc6-56e9-b03c-15031e8a8755', 'business-development/entwicklung', $wiki$Entwicklung$wiki$, $wiki$Alles zur internen Plattform **Wich Intern**: Ziele, Arbeitsweise, Architektur, Einrichtung, Entscheidungen.

## Einstieg
- [Wich Intern – Technische Dokumentation (Start)](/wiki/business-development/entwicklung/wich-intern)

## Bereiche
- [Projekt & Arbeitsweise](/wiki/ueberblick)
- [Architektur](/wiki/architektur)
- [Entwicklungsumgebung](/wiki/entwicklung)
- [Entscheidungen](/wiki/entscheidungen)
- [Vorlagen](/wiki/vorlagen)
$wiki$, 'published', 0)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('ff63f68d-4bc7-5761-a188-ec19524c24d6', 'f017c12e-5fc6-56e9-b03c-15031e8a8755', 'business-development/it-infrastruktur', $wiki$IT & Infrastruktur$wiki$, $wiki$Konten, Dienste und Betrieb der IT. Die meisten Seiten hier sind **nur für Admins** sichtbar.

## Bereiche
- [Betrieb](/wiki/betrieb) – Konten und Dienste, E-Mail-Versand *(Admins)*
- [Admin](/wiki/admin) – Benutzer verwalten, Authenticator zurücksetzen *(Admins)*

## Bei IT-Problemen
Technisches (Drucker, Zugänge, Störungen): an **Caleb** – per WhatsApp, bei Ausfall anrufen.
$wiki$, 'published', 1)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('313a22f1-4f71-5a78-90a2-bff532f46dbf', null, 'marketing', $wiki$Marketing$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- [Performance Marketing](/wiki/marketing/performance-marketing)
- [Foto- / Videograf · Social + Content](/wiki/marketing/foto-video-social-content)

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| Meta Ads, Google Ads | Werbung |
| Canva, Adobe | Gestaltung |
| Social-Media-Kanäle | Reichweite |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 4)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('b3640078-7bf9-591e-a62e-7a10dd27944d', '313a22f1-4f71-5a78-90a2-bff532f46dbf', 'marketing/performance-marketing', $wiki$Performance Marketing$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| Meta Ads + Pixel | Werbeanzeigen Facebook/Instagram |
| Google Ads | Suchanzeigen |
| GA4, Vibetrack | Auswertung, Tracking |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 0)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('4423c3f2-e69f-5246-95fa-ed520ed26379', '313a22f1-4f71-5a78-90a2-bff532f46dbf', 'marketing/foto-video-social-content', $wiki$Foto- / Videograf · Social + Content$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| Canva, Adobe | Grafik, Bild, Video |
| Instagram, Facebook, TikTok, YouTube | Kanäle |
| Frame.io, Wistia, Loom | Video-Abstimmung und -Hosting |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 1)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('b6e4d194-9508-506f-b36e-fbe02948cdcd', null, 'akquise', $wiki$Akquise$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- [Akquisiteur](/wiki/akquise/akquisiteur)
- [Setter](/wiki/akquise/setter)

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| Wich Akquise-Tool | Eigentümer-Leads bis zum Auftrag |
| onOffice | CRM nach Auftrag |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 5)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('557d80c2-7a07-59ac-b91f-1f0e5d832f84', 'b6e4d194-9508-506f-b36e-fbe02948cdcd', 'akquise/akquisiteur', $wiki$Akquisiteur$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| Wich Akquise-Tool | Eigentümer-Leads bis zum Auftrag |
| onOffice | Übergabe nach Auftrag |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 0)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('64de2599-48f0-523b-9e4f-dd25e69c7381', 'b6e4d194-9508-506f-b36e-fbe02948cdcd', 'akquise/setter', $wiki$Setter$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| Wich Akquise-Tool | Leads, Termine |
| onOffice CTI / Telefon | Anrufe |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 1)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('01828b38-1bd1-5234-a908-2b95e7606cd7', null, 'verkauf', $wiki$Verkauf$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- [Verkaufsmakler](/wiki/verkauf/verkaufsmakler)

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| onOffice | CRM für Verkauf und Fulfillment |
| ImmoScout24, Immowelt, Kleinanzeigen | Inserate |
| Sprengnetter | Bewertungen |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 6)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('3cc3bb79-2110-5435-a909-bfb373d2a4f5', '01828b38-1bd1-5234-a908-2b95e7606cd7', 'verkauf/verkaufsmakler', $wiki$Verkaufsmakler$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| onOffice | Objekte, Interessenten, Termine |
| ImmoScout24, Immowelt, Kleinanzeigen | Portale |
| Sprengnetter | Bewertung |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 0)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('ebed237d-5927-5998-a7ad-8f89a2c60a4b', null, 'finanzen', $wiki$Finanzen$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- [Buchhaltung / Controlling](/wiki/finanzen/buchhaltung-controlling)

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| easybill, GetMyInvoices | Rechnungen, Belege |
| Commitly | Liquiditätsplanung |
| DATEV | Austausch mit Steuerberatung |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 7)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('44f095f3-047a-527b-b5d9-b2d284adf90f', 'ebed237d-5927-5998-a7ad-8f89a2c60a4b', 'finanzen/buchhaltung-controlling', $wiki$Buchhaltung / Controlling$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| easybill | Rechnungen |
| GetMyInvoices | Belege |
| Commitly | Liquidität |
| DATEV | Steuerberatung |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 0)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('3adb9b22-69f0-52ff-84f9-c639cb4b4a33', null, 'personal', $wiki$Personal$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- [Recruiting](/wiki/personal/recruiting)
- [Lohn / Abrechnung](/wiki/personal/lohn-abrechnung)

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| Recruitee | Recruiting |
| Memberspot | Schulungen, Onboarding |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 8)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('c765bcc2-2a25-5a27-9e12-5fe2ee993828', '3adb9b22-69f0-52ff-84f9-c639cb4b4a33', 'personal/recruiting', $wiki$Recruiting$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| Recruitee | Bewerbungen, Stellen |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 0)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('d351ed1f-59e5-5804-b3cb-ec8792cb4c76', '3adb9b22-69f0-52ff-84f9-c639cb4b4a33', 'personal/lohn-abrechnung', $wiki$Lohn / Abrechnung$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| … | … |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 1)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('110857d5-b09f-5089-9e14-9ec8d20ce4fd', null, 'organisation', $wiki$Organisation$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Dieser Bereich pflegt die Seite selbst: oben **„Änderung vorschlagen“**. Ein Admin gibt frei.

## Aufgaben des Bereichs
- …

## Ansprechpartner
| Rolle | Person |
|---|---|
| Leitung | … |
| Vertretung | … |

## Unterseiten
- [Backoffice](/wiki/organisation/backoffice)

## Wichtige Abläufe
1. …

## Werkzeuge
| Werkzeug | Wofür |
|---|---|
| Microsoft 365 | E-Mail, Dokumente, OneDrive |
| onOffice | CRM |
| FRITZ!Box, Yealink | Telefonie |

## Kennzahlen
- …

## Einarbeitung für neue Kolleg:innen
- Erste Woche: …
$wiki$, 'published', 9)
on conflict (path) do nothing;
insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('523aab96-0b51-53a2-9f93-68cd36c822cd', '110857d5-b09f-5089-9e14-9ec8d20ce4fd', 'organisation/backoffice', $wiki$Backoffice$wiki$, $wiki$> **Vorlage – bitte ausfüllen.** Wer diese Rolle ausübt, beschreibt sie hier – über **„Änderung vorschlagen“**.

## Die Rolle in einem Satz
…

## Aufgaben
- …

## Ein typischer Tag / eine typische Woche
- …

## Abläufe Schritt für Schritt
1. …

## Werkzeuge und Zugänge
| Werkzeug | Wofür |
|---|---|
| onOffice | Vorgänge, Aufgaben |
| Microsoft 365 | E-Mail, Dokumente |
| WhatsApp Business | Kundenkontakt |

## Ziele und Kennzahlen
- …

## Einarbeitung (erste zwei Wochen)
- …

## Häufige Fragen
| Frage | Antwort |
|---|---|
| … | … |
$wiki$, 'published', 0)
on conflict (path) do nothing;
update public.pages set parent_id = '4767d93b-8e5d-5069-8a98-6090dd8c6e84' where path = 'business-development/entwicklung/wich-intern';
insert into public.page_access (page_id, role) select id, 'everyone' from public.pages where path = 'business-development/entwicklung/wich-intern' on conflict do nothing;

-- 3. Who may see (page_access) and who may edit (page_editors)
insert into public.page_access (page_id, role) values ('361bcc75-4d68-57b8-9910-3da2b26e1694', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('e9593e7f-f4b6-5758-8cd3-baf738293925', 'management') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('e9593e7f-f4b6-5758-8cd3-baf738293925', 'management') on conflict do nothing;
insert into public.page_access (page_id, role) values ('f017c12e-5fc6-56e9-b03c-15031e8a8755', 'everyone') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('f017c12e-5fc6-56e9-b03c-15031e8a8755', 'bizdev') on conflict do nothing;
insert into public.page_access (page_id, role) values ('4767d93b-8e5d-5069-8a98-6090dd8c6e84', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('ff63f68d-4bc7-5761-a188-ec19524c24d6', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('313a22f1-4f71-5a78-90a2-bff532f46dbf', 'everyone') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('313a22f1-4f71-5a78-90a2-bff532f46dbf', 'marketing') on conflict do nothing;
insert into public.page_access (page_id, role) values ('b3640078-7bf9-591e-a62e-7a10dd27944d', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('4423c3f2-e69f-5246-95fa-ed520ed26379', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('b6e4d194-9508-506f-b36e-fbe02948cdcd', 'everyone') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('b6e4d194-9508-506f-b36e-fbe02948cdcd', 'akquise') on conflict do nothing;
insert into public.page_access (page_id, role) values ('557d80c2-7a07-59ac-b91f-1f0e5d832f84', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('64de2599-48f0-523b-9e4f-dd25e69c7381', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('01828b38-1bd1-5234-a908-2b95e7606cd7', 'everyone') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('01828b38-1bd1-5234-a908-2b95e7606cd7', 'sales') on conflict do nothing;
insert into public.page_access (page_id, role) values ('3cc3bb79-2110-5435-a909-bfb373d2a4f5', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('ebed237d-5927-5998-a7ad-8f89a2c60a4b', 'management') on conflict do nothing;
insert into public.page_access (page_id, role) values ('ebed237d-5927-5998-a7ad-8f89a2c60a4b', 'finance') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('ebed237d-5927-5998-a7ad-8f89a2c60a4b', 'finance') on conflict do nothing;
insert into public.page_access (page_id, role) values ('44f095f3-047a-527b-b5d9-b2d284adf90f', 'management') on conflict do nothing;
insert into public.page_access (page_id, role) values ('44f095f3-047a-527b-b5d9-b2d284adf90f', 'finance') on conflict do nothing;
insert into public.page_access (page_id, role) values ('3adb9b22-69f0-52ff-84f9-c639cb4b4a33', 'management') on conflict do nothing;
insert into public.page_access (page_id, role) values ('3adb9b22-69f0-52ff-84f9-c639cb4b4a33', 'hr') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('3adb9b22-69f0-52ff-84f9-c639cb4b4a33', 'hr') on conflict do nothing;
insert into public.page_access (page_id, role) values ('c765bcc2-2a25-5a27-9e12-5fe2ee993828', 'management') on conflict do nothing;
insert into public.page_access (page_id, role) values ('c765bcc2-2a25-5a27-9e12-5fe2ee993828', 'hr') on conflict do nothing;
insert into public.page_access (page_id, role) values ('d351ed1f-59e5-5804-b3cb-ec8792cb4c76', 'management') on conflict do nothing;
insert into public.page_access (page_id, role) values ('d351ed1f-59e5-5804-b3cb-ec8792cb4c76', 'hr') on conflict do nothing;
insert into public.page_access (page_id, role) values ('110857d5-b09f-5089-9e14-9ec8d20ce4fd', 'everyone') on conflict do nothing;
insert into public.page_editors (page_id, role) values ('110857d5-b09f-5089-9e14-9ec8d20ce4fd', 'office') on conflict do nothing;
insert into public.page_access (page_id, role) values ('523aab96-0b51-53a2-9f93-68cd36c822cd', 'everyone') on conflict do nothing;

-- 4. Move the technical documentation (addresses stay the same)
update public.pages set parent_id = (select id from public.pages where path = 'business-development/entwicklung'), position = 1 where path = 'ueberblick';
update public.pages set parent_id = (select id from public.pages where path = 'business-development/entwicklung'), position = 2 where path = 'architektur';
update public.pages set parent_id = (select id from public.pages where path = 'business-development/entwicklung'), position = 3 where path = 'entwicklung';
update public.pages set parent_id = (select id from public.pages where path = 'business-development/entwicklung'), position = 4 where path = 'entscheidungen';
update public.pages set parent_id = (select id from public.pages where path = 'business-development/entwicklung'), position = 5 where path = 'vorlagen';
update public.pages set parent_id = (select id from public.pages where path = 'business-development/it-infrastruktur'), position = 0 where path = 'betrieb';
update public.pages set parent_id = (select id from public.pages where path = 'business-development/it-infrastruktur'), position = 1 where path = 'admin';
update public.pages set parent_id = (select id from public.pages where path = 'allgemein'), position = 0 where path = 'ueberblick/wiki-benutzen';
update public.pages set position = 0 where path = 'start';

-- Clearer titles (only if not edited in the wiki)
update public.pages set title = 'Projekt & Arbeitsweise' where path = 'ueberblick'  and updated_by is null and created_by is null;
update public.pages set title = 'Entwicklungsumgebung'   where path = 'entwicklung' and updated_by is null and created_by is null;
update public.pages set title = 'Seitenvorlage'          where path = 'vorlagen/seitenvorlage' and updated_by is null and created_by is null;

-- Technical pages may be edited by Business Development
insert into public.page_editors (page_id, role)
select id, 'bizdev' from public.pages where path in ('business-development/entwicklung', 'business-development/it-infrastruktur')
on conflict do nothing;

-- 5. Start page = company wiki home (only if nobody has edited it)
update public.pages set content_md = $wiki$Willkommen im **Wich Intern Wiki** – das Wissen der Wich Immobilien GmbH an einem Ort.

> **Neu hier?** Lies zuerst [Wiki benutzen](/wiki/ueberblick/wiki-benutzen).
> Fehlt etwas oder ist etwas falsch? Auf jeder Seite **„Änderung vorschlagen“** – ein Admin gibt frei.

## Unternehmensbereiche
| Bereich | Inhalt |
|---|---|
| [Allgemein](/wiki/allgemein) | Für alle: Wiki-Anleitung, Onboarding |
| [Geschäftsführung](/wiki/geschaeftsfuehrung) | Nur Geschäftsführung |
| [Business Development](/wiki/business-development) | Entwicklung (Wich Intern), IT & Infrastruktur |
| [Marketing](/wiki/marketing) | Performance Marketing · Foto/Video, Social + Content |
| [Akquise](/wiki/akquise) | Akquisiteur · Setter |
| [Verkauf](/wiki/verkauf) | Verkaufsmakler |
| [Finanzen](/wiki/finanzen) | Buchhaltung / Controlling *(Geschäftsführung + Finanzen)* |
| [Personal](/wiki/personal) | Recruiting · Lohn / Abrechnung *(Geschäftsführung + Personal)* |
| [Organisation](/wiki/organisation) | Backoffice |

```mermaid
flowchart TB
  GF["Geschäftsführung"] -.-> BD["Business Development<br/>Entwicklung · IT & Infrastruktur"]
  GF --> MK["Marketing"]
  GF --> AQ["Akquise"]
  GF --> VK["Verkauf"]
  GF --> FI["Finanzen"]
  GF --> PE["Personal"]
  GF --> OR["Organisation"]
```
$wiki$
where path = 'start' and updated_by is null and created_by is null;

-- 6. Documentation: roles and decisions (only added once)
update public.pages
   set content_md = replace(content_md,
     '`roles` | Die 5 Rollen: `admin`, `management` (Geschäftsführung), `sales` (Vertrieb), `office`, `everyone` (Alle)',
     '`roles` | Rollen: `admin`, `management` (Geschäftsführung), `bizdev` (Business Development), `marketing`, `akquise`, `sales` (Verkauf), `finance` (Finanzen), `hr` (Personal), `office` (Organisation), `everyone` (Alle)')
 where path = 'architektur/datenbank';

update public.pages
   set content_md = replace(content_md,
     '- Rollen: `admin`, `management`, `sales`, `office` – mehrere so:',
     '- Rollen: `admin`, `management` (Geschäftsführung), `bizdev` (Business Development), `marketing`, `akquise`, `sales` (Verkauf), `finance` (Finanzen), `hr` (Personal), `office` (Organisation) – mehrere so:')
 where path = 'admin/benutzer-verwalten';

update public.pages
   set content_md = replace(content_md, E'|---|---|---|---|\n', E'|---|---|---|---|\n' ||
     E'| 18.11.2026 | Wiki-Struktur nach Organigramm: Bereiche als oberste Ebene, Rollen-Seiten als Vorlagen | Jeder findet sein Wissen dort, wo er im Unternehmen arbeitet | Caleb |\n' ||
     E'| 18.11.2026 | Neue Rollen je Bereich: `marketing`, `akquise`, `finance`, `hr`, `bizdev`; `sales` = Verkauf, `office` = Organisation | Bearbeitungsrechte je Bereich (Bereichs-Bearbeiter) | Caleb |\n' ||
     E'| 18.11.2026 | Finanzen und Personal nur für Geschäftsführung + eigenen Bereich sichtbar; Geschäftsführung nur für Geschäftsführung | Vertrauliche Inhalte | Caleb |\n' ||
     E'| 18.11.2026 | Technische Doku unter Business Development → Entwicklung / IT & Infrastruktur; Adressen bleiben gleich | Keine kaputten Links | Caleb |\n')
 where path = 'entscheidungen/entscheidungslog'
   and content_md not like '%Wiki-Struktur nach Organigramm%';
