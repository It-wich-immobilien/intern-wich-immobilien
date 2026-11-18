-- =====================================================================
-- intern-wich-immobilien – WICH-1.2 (Update 2): Doku-Aktualisierung
-- Generated from docs/ on 18.11.2026.
-- * New pages are added (e.g. "Wiki benutzen").
-- * Existing pages are updated ONLY if nobody has edited them in the wiki
--   (updated_by and created_by are empty). Edits made in the wiki are never overwritten.
--
-- How to run: Supabase (wich-dev) → SQL Editor → paste everything → Run.
-- Requires 0002–0004.
-- =====================================================================

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('8bf3944f-3a22-552c-9dc3-3c6d95cf71d1', null, 'start', $wiki$Startseite$wiki$, $wiki$Willkommen! Hier steht alles zur internen Plattform der Wich Immobilien GmbH:
was sie kann, wie sie gebaut ist, wie man sie betreibt und warum sie so gebaut ist.

> **Neu im Projekt?** Lies zuerst [Projekt und Ziele](/wiki/ueberblick/projekt-und-ziele),
> dann [Arbeitsweise](/wiki/ueberblick/arbeitsweise) und richte dir danach die
> [Entwicklungsumgebung](/wiki/entwicklung/einrichtung) ein.

## Seitenbaum

| Bereich | Seite | Für wen |
|---|---|---|
| **1 Überblick** | [Projekt und Ziele](/wiki/ueberblick/projekt-und-ziele) | alle |
| | [Arbeitsweise: Tickets, Updates, Git](/wiki/ueberblick/arbeitsweise) | Entwicklung |
| | [Dokumentationsregeln](/wiki/ueberblick/dokumentationsregeln) | Entwicklung |
| | [Wiki benutzen: Lesen, Bearbeiten, Vorschlagen](/wiki/ueberblick/wiki-benutzen) | alle |
| **2 Architektur** | [Systemüberblick](/wiki/architektur/systemueberblick) | Entwicklung |
| | [Datenbank, Rollen und Zugriffsrechte](/wiki/architektur/datenbank) | Entwicklung |
| | [Anmeldung und Sicherheit](/wiki/architektur/anmeldung-und-sicherheit) | Entwicklung |
| **3 Entwicklung** | [Entwicklungsumgebung einrichten](/wiki/entwicklung/einrichtung) | Entwicklung |
| | [Fehlerbehebung – bekannte Probleme](/wiki/entwicklung/fehlerbehebung) | Entwicklung |
| **4 Betrieb** | [Konten und Dienste](/wiki/betrieb/konten-und-dienste) | Admin |
| | [E-Mail-Versand (Supabase + Brevo)](/wiki/betrieb/e-mail-versand) | Admin |
| **5 Admin** | [Benutzer verwalten](/wiki/admin/benutzer-verwalten) | Admin |
| | [Authenticator zurücksetzen](/wiki/admin/authenticator-zuruecksetzen) | Admin |
| **6 Entscheidungen** | [Entscheidungslog](/wiki/entscheidungen/entscheidungslog) | alle |
| | [Offene Punkte](/wiki/entscheidungen/offene-punkte) | alle |
| **Vorlagen** | [Seitenvorlage](/wiki/vorlagen/seitenvorlage) | Entwicklung |

Änderungen am Code stehen im CHANGELOG (im Repository).

## In der App lesen
Diese Seiten sind auch **in der App** unter **Wiki** zu finden – mit Seitenbaum, gezeichneten Diagrammen
und Zugriffsrechten (Admin-Seiten sehen nur Admins).

## Hinweis zum Format
Jede Seite beginnt mit einem Kopfbereich (`titel`, `bereich`, `zugriff`, `stand`, `autor`).
Diese Angaben übernimmt die Dokumentationsplattform (WICH-1.2) beim Import –
`zugriff` legt fest, wer die Seite später sehen darf.
Diagramme sind im Format **Mermaid** geschrieben; GitHub und später die Plattform zeigen sie als Grafik an.
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('29e25308-ba32-5255-9794-aa72196a83ce', null, 'ueberblick', $wiki$Überblick$wiki$, $wiki$Seiten in diesem Bereich:

- [Arbeitsweise: Tickets, Updates, Git](/wiki/ueberblick/arbeitsweise)
- [Dokumentationsregeln](/wiki/ueberblick/dokumentationsregeln)
- [Projekt und Ziele](/wiki/ueberblick/projekt-und-ziele)
- [Wiki benutzen: Lesen, Bearbeiten, Vorschlagen](/wiki/ueberblick/wiki-benutzen)
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('07585a13-4f1f-567c-8c10-35f7b314e3c5', null, 'architektur', $wiki$Architektur$wiki$, $wiki$Seiten in diesem Bereich:

- [Anmeldung und Sicherheit](/wiki/architektur/anmeldung-und-sicherheit)
- [Datenbank, Rollen und Zugriffsrechte](/wiki/architektur/datenbank)
- [Systemüberblick](/wiki/architektur/systemueberblick)
$wiki$, 'published', 2)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('dd4e2084-1527-582c-a4bc-8e3e5235e2ad', null, 'entwicklung', $wiki$Entwicklung$wiki$, $wiki$Seiten in diesem Bereich:

- [Entwicklungsumgebung einrichten](/wiki/entwicklung/einrichtung)
- [Fehlerbehebung – bekannte Probleme](/wiki/entwicklung/fehlerbehebung)
$wiki$, 'published', 3)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('2566bfcf-efd0-57f6-84c4-df4c27c0c939', null, 'betrieb', $wiki$Betrieb$wiki$, $wiki$Seiten in diesem Bereich:

- [E-Mail-Versand (Supabase + Brevo)](/wiki/betrieb/e-mail-versand)
- [Konten und Dienste](/wiki/betrieb/konten-und-dienste)
$wiki$, 'published', 4)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('94e5d3a6-c22f-552d-8639-b53129847394', null, 'admin', $wiki$Admin$wiki$, $wiki$Seiten in diesem Bereich:

- [Authenticator einer Person zurücksetzen](/wiki/admin/authenticator-zuruecksetzen)
- [Benutzer verwalten](/wiki/admin/benutzer-verwalten)
$wiki$, 'published', 5)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('a448b058-cd65-54a2-9107-f63223ace20c', null, 'entscheidungen', $wiki$Entscheidungen$wiki$, $wiki$Seiten in diesem Bereich:

- [Entscheidungslog](/wiki/entscheidungen/entscheidungslog)
- [Offene Punkte](/wiki/entscheidungen/offene-punkte)
$wiki$, 'published', 6)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('60301d90-12a2-52d9-95d6-5ba0daa4d1c2', null, 'vorlagen', $wiki$Vorlagen$wiki$, $wiki$Seiten in diesem Bereich:

- [Seitentitel](/wiki/vorlagen/seitenvorlage)
$wiki$, 'published', 7)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('8f34fb6e-39ca-5fcb-bd37-fb8c159cc163', '29e25308-ba32-5255-9794-aa72196a83ce', 'ueberblick/arbeitsweise', $wiki$Arbeitsweise: Tickets, Updates, Git$wiki$, $wiki$## Tickets in onOffice
Tickets sind **Aufgaben in onOffice** (Modul Aufgaben, Art „To Do“).

| Ebene | Beispiel | Bedeutung |
|---|---|---|
| Großes Ticket | `WICH-1 Dokumentationsplattform` | Ein großes Ziel. Wird erst geschlossen, wenn alle Teilaufgaben erledigt sind |
| Teilaufgabe | `WICH-1.1 Login und Rollen` | Ein Schritt zum Ziel, mit Soll-Aufwand und Deadline |

- **Verantwortung:** Niclas (Abnahme) · **Bearbeiter:** Caleb
- Jede Aufgabe hat: Ziel, Umfang, „Fertig, wenn …“
- Das Projekte-Modul ist nicht freigeschaltet – die Nummerierung hält die Tickets zusammen.

## Updates
Code wird in **Updates** geliefert (z. B. „WICH-1.1 · Update 3b“) – als ZIP-Datei mit allen geänderten Dateien.
- Dateinamen bleiben **immer gleich**; ein Update ersetzt die alten Dateien.
- Versionen und Verlauf speichert **Git**, nicht der Dateiname.
- Ausnahme: **Datenbank-Änderungen** werden nummeriert (`0001_…`, `0002_…`), weil die Reihenfolge zählt.

## Git
```mermaid
gitGraph
  commit id: "Initial commit"
  branch wich-1-dokumentation
  checkout wich-1-dokumentation
  commit id: "1.1 Update 1"
  commit id: "1.1 Update 2"
  commit id: "1.1 Update 3a-3c"
  commit id: "1.2 …"
  checkout main
  merge wich-1-dokumentation id: "nach Abnahme"
```

| Regel | Umsetzung |
|---|---|
| Ein Branch pro großem Ticket | `wich-1-dokumentation` |
| Nach jedem Update: Commit **und** Push | Sicherung auf GitHub, `main` bleibt unberührt |
| Commit-Nachricht | `WICH-1.1 Update 3b: Authenticator-App Pflicht, Dashboard mit Rollen` |
| Merge in `main` | erst wenn das große Ticket getestet **und von Niclas abgenommen** ist |
| Vor jedem Commit | Liste prüfen: **keine** `.env`, kein `node_modules` |

Git wird über **VS Code** bedient (Branch unten links, Source Control links).

## Umgebungen
| Umgebung | Datenbank | Daten | Wer ändert |
|---|---|---|---|
| Entwicklung (lokal) | Supabase **wich-dev** | nur Testdaten | Entwicklung |
| Live (später) | Supabase **wich-prod** | echte Daten | nur über freigegebenen `main` |

## Regeln aus der Arbeitsweise von Niclas (Kurzfassung)
- **Selbst machen:** alles, was sich schnell rückgängig machen lässt.
- **Vorher fragen:** echte Kundendaten / onOffice-Änderungen · Geld · Außenwirkung · Prozessänderungen.
- **Vorschläge** immer im Format: Problem · Weg A / B · Empfehlung · Kosten/Zeit (und: geht es ohne Geld?).
- **Geht etwas schief** (Kunden, Daten, Geld): sofort Niclas anrufen.
- **Freitag bis 13 Uhr:** Stand melden – fertig / in Arbeit / wartet / blockiert.
- **Eins nach dem anderen**, jede Änderung dokumentiert, mit Rückweg.
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('e4c64c3b-c821-5457-82cb-cbb2b85fd207', '29e25308-ba32-5255-9794-aa72196a83ce', 'ueberblick/dokumentationsregeln', $wiki$Dokumentationsregeln$wiki$, $wiki$Ziel: Jemand Neues kann das Projekt verstehen und weiterführen, **ohne zu fragen**.

## Wo lebt die Dokumentation?
**Ab 18.11.2026 ist das Wiki in der App die Quelle.** Seiten werden dort gelesen und bearbeitet.
Der Ordner `docs/` im Repo war die Grundlage für den ersten Import. Updates aus der Entwicklung
werden per SQL eingespielt und überschreiben **nur Seiten, die im Wiki noch niemand bearbeitet hat**.

## Wann wird dokumentiert?
**Bei jedem Update** – nicht erst am Ende. Ein Update ist erst fertig, wenn die Doku stimmt.

| Was hat sich geändert? | Wo dokumentieren |
|---|---|
| Jede Code-Änderung | `CHANGELOG.md` – eine Zeile in einfachen Worten |
| Neue Entscheidung (Werkzeug, Vorgehen, Struktur) | [Entscheidungslog](/wiki/entscheidungen/entscheidungslog) |
| Neue Funktion für Nutzer | passende Seite in der Doku + später Schulungsunterlage |
| Neue Einstellung in einem Dienst (Supabase, Brevo, DNS …) | [Konten und Dienste](/wiki/betrieb/konten-und-dienste) oder eigene Betriebsseite |
| Neuer Admin-Handgriff | Seite unter **5 Admin** |
| Problem gelöst, das wieder auftreten kann | [Fehlerbehebung](/wiki/entwicklung/fehlerbehebung) |
| Etwas bleibt offen | [Offene Punkte](/wiki/entscheidungen/offene-punkte) |

## Wie wird geschrieben?
- **Sprache:** Deutsch. Code, Datei- und Variablennamen bleiben Englisch.
- **Einfach:** kurze Sätze, Schritt für Schritt, Fachbegriffe beim ersten Mal erklären.
- **Neue Seiten** immer aus der [Seitenvorlage](/wiki/vorlagen/seitenvorlage).
- **Kopfbereich** (`titel`, `bereich`, `zugriff`, `stand`, `autor`) immer ausfüllen und `stand` aktualisieren.
- **Diagramme** als Mermaid (Text) – lassen sich ändern und in Git vergleichen.
- **Bilder** (Screenshots) in `docs/bilder/<bereich>/` ablegen und einbinden:
  `![Beschreibung](../bilder/04-betrieb/brevo-smtp.png)`.
  **Vorher prüfen:** keine Passwörter, Schlüssel, Kundendaten oder E-Mail-Adressen Dritter im Bild.

## Was NIE in die Doku gehört
- Passwörter, API-Schlüssel, Tokens, SMTP-Schlüssel → nur in den **Passwort-Manager**
- Echte Kundendaten
- Gehälter, Bewerbungsunterlagen, interne CEO-Daten

## Zugriff
Der Kopfbereich `zugriff` steuert später in der Plattform, wer eine Seite sieht:
`alle` · `admin` · `management` · `sales` · `office` – oder einzelne Personen.
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('ba3072f2-383a-506b-9f65-4f373f19fc7d', '29e25308-ba32-5255-9794-aa72196a83ce', 'ueberblick/projekt-und-ziele', $wiki$Projekt und Ziele$wiki$, $wiki$## Worum geht es?
**Wich Intern** ist die interne Plattform der Wich Immobilien GmbH. Sie wird schrittweise zum
zentralen Arbeitsort für alle Mitarbeitenden:

1. **Dokumentation und Onboarding** – Firmenwissen an einem Ort, wie ein Firmen-Wiki
2. **KI-Chat** – Fragen stellen und Antworten mit Link zur passenden Seite bekommen
3. **Persönliches Dashboard** – Aufgaben, Termine, Kennzahlen, Morgen-Briefing
4. **KI-Agenten** – erledigen vorbereitende Arbeit, Menschen geben frei
5. **onOffice-Anbindung** – Daten aus dem CRM nutzen, ohne doppelt einzutippen

## Phasen
```mermaid
flowchart LR
  P1["Phase 1<br/>Fundament<br/>Login, Rollen, Doku, KI-Chat"] --> P2["Phase 2<br/>Daten<br/>onOffice-Anbindung"]
  P2 --> P3["Phase 3<br/>Erste Agenten<br/>mit Freigabe durch Menschen"]
  P3 --> P4["Phase 4<br/>Ausbau<br/>Abteilung für Abteilung"]
```

## Aktueller Stand (17.11.2026)
| Ticket | Inhalt | Status |
|---|---|---|
| **WICH-1** | Dokumentationsplattform (großes Ziel, Deadline 18.12.2026) | in Arbeit |
| WICH-1.1 | Login und Rollen | ✅ technisch fertig, Abnahme offen |
| WICH-1.2 | Dokumentationsseiten | in Arbeit – Update 1: Wiki lesen ✅ · Update 2: Bearbeiten mit Freigabe |
| WICH-1.3 | KI-Chat | geplant |
| WICH-1.4 | Anleitung und Abnahme | geplant |

## Grundsätze
- **Datenschutz zuerst:** Echte Kundendaten erst nach Freigabe; Entwicklung nur mit Testdaten.
- **Firmenkonten:** Nur Firmenkonten, Firmengeräte, Firmenzahlung.
- **Mensch entscheidet:** KI bereitet vor, Menschen geben frei – bis sich ein Agent bewährt hat.
- **Deutsch ist Arbeitssprache:** Die App ist auf Deutsch, mit Umschalter auf Englisch.
- **Alles dokumentiert:** Jede Änderung wird hier festgehalten (siehe [Dokumentationsregeln](/wiki/ueberblick/dokumentationsregeln)).

## Beteiligte
| Person | Rolle im Projekt |
|---|---|
| Niclas Wich | Geschäftsführung – Verantwortung, Abnahme, Freigaben |
| Caleb James | IT / Digitalisierung & KI – Planung, Umsetzung, Dokumentation |
$wiki$, 'published', 2)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('b03f7a02-67ed-5715-9f79-eeb7a320b135', '29e25308-ba32-5255-9794-aa72196a83ce', 'ueberblick/wiki-benutzen', $wiki$Wiki benutzen: Lesen, Bearbeiten, Vorschlagen$wiki$, $wiki$**Worum geht es?** So findest du Wissen im Wiki, schlägst neue Seiten vor und änderst bestehende.

## Kurz und knapp
- **Lesen:** oben auf **Wiki** klicken, links im Seitenbaum navigieren.
- **Neue Seite:** auf einer Seite **„Unterseite vorschlagen“** – nach Freigabe durch einen Admin ist sie für alle sichtbar.
- **Ändern:** **„Änderung vorschlagen“** erscheint nur bei Seiten, die du bearbeiten darfst. Die alte Version bleibt online, bis ein Admin freigibt.

## Wer darf was?
| | Lesen | Bestehende Seite ändern | Neue Seite anlegen |
|---|---|---|---|
| **Admin** | alles | direkt, sofort online | direkt, sofort online |
| **Alle anderen** | Seiten, die für dich freigegeben sind | eigene Seiten und Seiten deines Bereichs – **mit Freigabe** | unter jeder Seite, die du lesen kannst – **mit Freigabe** |

Ob du eine Seite bearbeiten darfst, hängt ab von:
1. Du hast sie **selbst angelegt**, oder
2. Deine **Rolle** (z. B. Vertrieb) ist als **Bearbeiter** für diesen Bereich eingetragen (gilt auch für alle Unterseiten).

## Der Ablauf einer Änderung
```mermaid
flowchart LR
  A["Du: Änderung vorschlagen"] --> B["Zur Freigabe einreichen"]
  B --> C{"Admin prüft<br/>Wiki → Freigaben"}
  C -- Freigeben --> D["Neue Version ist online"]
  C -- Ablehnen + Kommentar --> E["Du siehst den Kommentar<br/>unter „Meine Vorschläge“"]
```

## Der Editor
- **„/“ tippen** öffnet das Menü: Überschrift, Liste, Tabelle, Bild, Code …
- **Diagramm:** „/“ → **Code-Block** → Sprache **„Mermaid (Diagramm)“** wählen → Diagramm als Text schreiben.
- Reiter **Markdown:** Inhalt als Text bearbeiten (für Fortgeschrittene).
- Reiter **Vorschau:** so sieht die Seite nach dem Speichern aus.

## Meine Vorschläge
Links unten im Wiki: **„Meine Vorschläge“** zeigt den Status:
**Wartet auf Freigabe** · **Freigegeben** · **Abgelehnt** (mit Kommentar) · **Zurückgezogen**.
Offene Vorschläge kannst du **weiter bearbeiten** oder **zurückziehen**.

## Versionen
Jede Seite hat **„Versionen“**: Wer hat wann was geändert – jede Version ist ansehbar.
Admins können eine ältere Version **wiederherstellen** (dabei entsteht eine neue Version, nichts geht verloren).

## Für Admins
- **Wiki → Freigaben** (rote Zahl = offene Vorschläge): links aktuelle Version, rechts Vorschlag → **Freigeben** oder **Ablehnen** mit Kommentar.
- Warnung „Seite wurde geändert, nachdem der Vorschlag begonnen wurde“: Beim Freigeben würde die neuere Version überschrieben – vorher abgleichen.
- **Bereichs-Bearbeiter festlegen** (bis es dafür eine Oberfläche gibt) im SQL Editor:
  ```sql
  insert into public.page_editors (page_id, role)
  select id, 'sales' from public.pages where path = 'vertrieb';
  ```
$wiki$, 'published', 3)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('5350e721-db71-5f93-b60e-1ea843f08dec', '07585a13-4f1f-567c-8c10-35f7b314e3c5', 'architektur/anmeldung-und-sicherheit', $wiki$Anmeldung und Sicherheit$wiki$, $wiki$## Für Nutzer in drei Sätzen
Nur freigeschaltete E-Mail-Adressen können ein Konto anlegen. Jede Anmeldung braucht
**Passwort + 6-stelligen Code** aus einer Authenticator-App. Erst dann sind Daten sichtbar.

## Registrierung (einmalig)
```mermaid
sequenceDiagram
  actor P as Person
  participant A as App
  participant S as Supabase
  participant B as Brevo
  P->>A: /registrieren – E-Mail + Passwort (min. 12 Zeichen)
  A->>S: Konto anlegen
  S->>S: Türsteher-Hook: E-Mail auf Freigabeliste?
  alt nicht freigeschaltet
    S-->>A: abgelehnt (403)
    A-->>P: „Diese E-Mail-Adresse ist nicht freigeschaltet.“
  else freigeschaltet
    S->>B: Bestätigungs-E-Mail senden
    B-->>P: E-Mail mit Link
    A-->>P: „Fast geschafft!“ + Button „E-Mail erneut senden“
    P->>A: Link öffnen → /auth/bestaetigen
    P->>A: Button „E-Mail-Adresse bestätigen“
    A->>S: Einmal-Token einlösen
    A-->>P: weiter zu /mfa/einrichten
    P->>A: QR-Code scannen, ersten Code eingeben
    A->>S: Authenticator bestätigen
    A-->>P: Dashboard
  end
```

**Warum ein Button statt direkter Bestätigung?** E-Mail-Sicherheitsfilter (z. B. Microsoft Defender)
öffnen Links automatisch. Würde schon das Öffnen bestätigen, wäre der Einmal-Link verbraucht,
bevor die Person klickt. Filter klicken keine Buttons.

## Jede Anmeldung
```mermaid
sequenceDiagram
  actor P as Person
  participant A as App
  participant S as Supabase
  P->>A: /anmelden – E-Mail + Passwort
  A->>S: prüfen
  S-->>A: OK, Stufe aal1
  A-->>P: /mfa/pruefen
  P->>A: 6-stelliger Code
  A->>S: Code prüfen
  S-->>A: OK, Stufe aal2
  A-->>P: Dashboard (Name, Rollen)
```

## Der Türsteher (`web/src/proxy.ts`)
Läuft **vor jeder Seite** und entscheidet, wohin jemand darf.
```mermaid
flowchart TD
  R[Anfrage an eine Seite] --> L{Angemeldet?}
  L -- nein --> PUB{Öffentliche Seite?<br/>/anmelden, /registrieren,<br/>/passwort-vergessen, /auth/*}
  PUB -- ja --> OK1[Seite zeigen]
  PUB -- nein --> TO_LOGIN[→ /anmelden]
  L -- ja --> GUEST{/anmelden oder<br/>/registrieren?}
  GUEST -- ja --> TO_HOME[→ Dashboard]
  GUEST -- nein --> AAL{Code in dieser<br/>Sitzung eingegeben?}
  AAL -- ja --> OK2[Seite zeigen]
  AAL -- nein --> HAS{Authenticator<br/>eingerichtet?}
  HAS -- ja --> CHECK[→ /mfa/pruefen]
  HAS -- nein --> SETUP[→ /mfa/einrichten]
```
- Die Sitzung wird mit `getClaims()` **auf Echtheit geprüft** (Cookies allein reichen nicht).
- Der Türsteher merkt sich das Ziel (`?next=`), z. B. „Neues Passwort festlegen“ nach dem Code.

## Seiten
| Adresse | Inhalt | Ohne Anmeldung |
|---|---|---|
| `/` | Dashboard: Name, Rollen, Systemstatus | nein |
| `/anmelden` | Anmeldung | ja |
| `/registrieren` | Registrierung | ja |
| `/passwort-vergessen` | Link zum Zurücksetzen anfordern | ja |
| `/passwort-neu` | Neues Passwort (über E-Mail-Link) | nein |
| `/auth/confirm` | Nimmt Links aus E-Mails entgegen, leitet weiter | ja |
| `/auth/bestaetigen` | Bestätigen-Button für E-Mail-Links | ja |
| `/mfa/einrichten` | Authenticator-App einrichten | nein |
| `/mfa/pruefen` | Code eingeben | nein |
| `/wiki` | Dokumentation (Wiki) – leitet zur Startseite | nein |
| `/wiki/<pfad>` | Eine Wiki-Seite, z. B. `/wiki/admin/benutzer-verwalten` | nein |
| `/wiki/bearbeiten/<id>` | Seite bearbeiten / Änderung vorschlagen | nein |
| `/wiki/neu?unter=<id>` | Neue Unterseite anlegen / vorschlagen | nein |
| `/wiki/versionen/<id>` | Versionen einer Seite | nein |
| `/wiki/vorschlaege` | Meine Vorschläge | nein |
| `/wiki/freigaben` | Freigaben (nur Admins) | nein |

## Sicherheitsmaßnahmen im Überblick
| Maßnahme | Schutz gegen |
|---|---|
| Freigabeliste + Hook | Fremde legen Konten an |
| E-Mail-Bestätigung | Registrierung mit fremder Adresse |
| Authenticator-Pflicht (TOTP) | Gestohlene Passwörter |
| Passwort min. 12 Zeichen | Erratbare Passwörter |
| Zugriffsregeln in der Datenbank (`aal2` + Rollen) | Fehler in der App, direkter Datenbankzugriff |
| Protokoll (`audit_log`) | Unklare Änderungen – wer, was, wann |
| Weiterleitungen nur innerhalb der App | Phishing über manipulierte Links |
| Neutrale Meldung bei „Passwort vergessen“ | Ausspähen, welche Adressen Konten haben |
| Max. 1 E-Mail pro Minute und Person | Missbrauch des E-Mail-Versands |
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('a5d2abd7-0aae-5805-a321-58522dba7ed6', '07585a13-4f1f-567c-8c10-35f7b314e3c5', 'architektur/datenbank', $wiki$Datenbank, Rollen und Zugriffsrechte$wiki$, $wiki$Quellen: `supabase/migrations/0001_foundation.sql` (Login, Rollen) · `0002_wiki.sql` (Wiki) · `0003_wiki_import_docs.sql` (Import der Doku)

## Tabellen
```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "1 Profil pro Konto"
  PROFILES ||--o{ USER_ROLES : "hat"
  ROLES ||--o{ USER_ROLES : "wird vergeben als"
  ALLOWED_EMAILS }o..o| AUTH_USERS : "erlaubt Registrierung"
  PROFILES ||--o{ AUDIT_LOG : "handelt (actor)"

  ALLOWED_EMAILS {
    text email PK "nur kleingeschrieben"
    text full_name
    text_array roles "Startrollen"
  }
  PROFILES {
    uuid id PK
    text email
    text full_name
    bool is_active
  }
  ROLES {
    text key PK
    text label
  }
  USER_ROLES {
    uuid user_id PK
    text role PK
    uuid granted_by
  }
  AUDIT_LOG {
    bigint id PK
    timestamptz at
    uuid actor
    text action
    text entity
    jsonb old_data
    jsonb new_data
  }
```

| Tabelle | Zweck |
|---|---|
| `roles` | Die 5 Rollen: `admin`, `management` (Geschäftsführung), `sales` (Vertrieb), `office`, `everyone` (Alle) |
| `allowed_emails` | **Freigabeliste.** Nur diese Adressen können ein Konto anlegen; legt auch die Startrollen fest |
| `profiles` | Ein Profil pro Person. `is_active = false` beim Austritt |
| `user_roles` | Wer hat welche Rolle (mehrere möglich; `everyone` immer) |
| `audit_log` | **Protokoll:** wer hat was wann geändert. Kann von niemandem bearbeitet oder gelöscht werden |

## Automatik in der Datenbank
| Name | Wann | Was |
|---|---|---|
| `hook_before_user_created` | vor jeder Registrierung | Prüft die Freigabeliste; fremde Adressen bekommen „nicht freigeschaltet“ |
| `handle_new_user` | nach jeder Registrierung | Legt das Profil an und vergibt die Rollen aus der Freigabeliste |
| `audit_trigger` | bei jeder Änderung an den Tabellen oben | Schreibt automatisch ins Protokoll |
| `log_event()` | aus der App aufgerufen | Protokolliert App-Ereignisse: `login`, `logout`, `login_mfa`, `mfa_enrolled`, `email_confirmed`, `password_changed` |

## Zugriffsregeln (Row Level Security)
Die Regeln stehen **in der Datenbank**, nicht nur in der App. Selbst bei einem Fehler in der App
oder direktem Zugriff gibt die Datenbank nichts heraus, was die Person nicht sehen darf.

1. **Ohne Authenticator-Code nichts:** Jede Tabelle verlangt Sicherheitsstufe `aal2`
   (Passwort **und** Code). Mit nur Passwort (`aal1`) sind alle Tabellen leer.
2. **Rollen-Regeln:**

| Tabelle | Lesen | Ändern |
|---|---|---|
| `roles` | alle | Admins |
| `allowed_emails` | Admins | Admins |
| `profiles` | alle (Kolleg:innen sehen sich gegenseitig) | Admins |
| `user_roles` | eigene Rollen; Admins alle | Admins |
| `audit_log` | Admins | niemand (nur die Automatik schreibt) |

## Wiki-Tabellen (WICH-1.2)
```mermaid
erDiagram
  PAGES ||--o{ PAGES : "Unterseiten (parent_id)"
  PAGES ||--o{ PAGE_ACCESS : "wer darf sehen"
  PAGES ||--o{ PAGE_VERSIONS : "Versionen"
  ROLES ||--o{ PAGE_ACCESS : "Rolle"
  PROFILES ||--o{ PAGE_ACCESS : "oder Person"
  PAGES {
    uuid id PK
    uuid parent_id FK
    text path "Adresse /wiki/<path>"
    text title
    text content_md "Inhalt als Markdown"
    jsonb content_json "Editor-Format (ab Update 2)"
    page_status status "draft, in_review, published, archived"
    int position
  }
  PAGE_ACCESS {
    uuid page_id FK
    text role "entweder Rolle"
    uuid user_id "oder Person"
  }
  PAGE_VERSIONS {
    uuid page_id FK
    int version
    text title
    text content_md
    page_status status
  }
```

| Tabelle | Zweck |
|---|---|
| `pages` | Wiki-Seiten als Baum (`parent_id`). `path` ist die Adresse, z. B. `admin/benutzer-verwalten`. Volltextsuche (Deutsch) über `search` |
| `page_access` | Wer eine Seite sehen darf: **Rolle** (z. B. `everyone`, `admin`) **oder** einzelne **Person** |
| `page_versions` | Jede Änderung an Titel, Inhalt oder Status wird automatisch als neue Version gespeichert |

**Regeln für Seiten:**
| | Lesen | Ändern |
|---|---|---|
| Admins | alle Seiten, auch Entwürfe | alles |
| Alle anderen | nur **veröffentlichte** Seiten mit passender Rolle oder persönlichem Eintrag | nur über **Vorschläge** mit Freigabe (siehe unten) |

## Bearbeiten mit Freigabe (WICH-1.2 Update 2, `0004_wiki_editing.sql`)
| Tabelle / Funktion | Zweck |
|---|---|
| `page_editors` | Welche **Rolle** einen Bereich bearbeiten darf – gilt für die Seite **und alle Unterseiten** |
| `page_change_requests` | **Vorschläge:** neue Seite (`kind = new`) oder Änderung (`kind = edit`), Status `pending` → `approved` / `rejected` / `withdrawn` |
| `can_edit_page()` | Darf die Person diese Seite bearbeiten? Admin · selbst angelegt · Rolle ist Bearbeiter des Bereichs |
| `wiki_admin_create_page()` | Admin legt eine Seite direkt an (eindeutige Adresse, gleiche Sichtbarkeit wie die übergeordnete Seite) |
| `wiki_review_change()` | Admin gibt frei oder lehnt ab – **nur mit Authenticator-Code** |

**Regeln für Vorschläge:**
- Einreichen: Änderung nur bei Seiten mit Bearbeitungsrecht; neue Seite unter jeder lesbaren Seite.
- Lesen: eigene Vorschläge; Admins alle.
- Eigene offene Vorschläge: ändern oder zurückziehen – **niemals selbst freigeben**.
- Bei Freigabe einer neuen Seite wird die vorschlagende Person **Ersteller** und darf die Seite künftig (mit Freigabe) ändern.

Ins Protokoll (`audit_log`) wird bei Seiten nur geschrieben **wer was** geändert hat – der Text selbst steht in `page_versions`.

Getestet am 17.11.2026 gegen eine lokale Postgres-Kopie: Fremde Adressen werden abgewiesen,
ohne Code ist nichts sichtbar, ein normaler Nutzer kann sich nicht selbst zum Admin machen,
das Protokoll lässt sich nicht löschen.
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('878a2cf2-ee28-5c4d-ba0b-14d1a9c98e44', '07585a13-4f1f-567c-8c10-35f7b314e3c5', 'architektur/systemueberblick', $wiki$Systemüberblick$wiki$, $wiki$## Bausteine
```mermaid
flowchart LR
  U["👤 Mitarbeiter:in<br/>Browser"] -->|HTTPS| APP

  subgraph APP["Next.js-App (web/)"]
    PX["Türsteher<br/>proxy.ts"] --> PG["Seiten<br/>Login, Dashboard, …"]
    PG --> SA["Server-Aktionen<br/>lib/auth/*"]
  end

  SA -->|Anmeldung, Daten| SB[("Supabase wich-dev<br/>Frankfurt (EU)<br/>Auth + Postgres")]
  PX -->|Sitzung prüfen| SB
  SB -->|SMTP| BR["Brevo<br/>E-Mail-Versand"]
  BR -->|Bestätigung, Passwort| U
  DNS["DNS bei ALL-INKL<br/>DKIM + DMARC"] -. erlaubt Versand für<br/>wich-immobilien.de .-> BR

  OR["OpenRouter EU<br/>(ab WICH-1.3)"]:::later
  OO["onOffice API<br/>(Phase 2)"]:::later
  classDef later stroke-dasharray: 5 5,opacity:0.6
```

| Baustein | Aufgabe | Wo |
|---|---|---|
| **Next.js 16** (React, TypeScript, Tailwind) | Die App: Seiten, Formulare, Türsteher | `web/` |
| **Supabase** | Anmeldung (Auth), Datenbank (Postgres), Zugriffsregeln | Projekt `wich-dev`, Region Frankfurt |
| **Brevo** | Versendet System-E-Mails (Bestätigung, Passwort) | Absender `it@wich-immobilien.de` |
| **ALL-INKL** | Domain und DNS von `wich-immobilien.de` | KAS → Tools → DNS-Einstellungen |
| **OpenRouter** (später) | KI-Modelle für den Chat, nur EU, keine Datenspeicherung | Business-Plan |
| **Cloudflare** (später) | Hosting der App unter einer Firmen-Subdomain | – |

## Ordnerstruktur des Repos
```text
intern-wich-immobilien/
├── .nvmrc                    Node-Version (26)
├── README.md                 Kurzüberblick + Start
├── CHANGELOG.md              Alle Updates in einfachen Worten
├── docs/                     Diese Dokumentation
├── supabase/migrations/      Datenbank-Änderungen, nummeriert
└── web/                      Die App
    ├── .env                  Schlüssel (nur lokal, nie hochladen)
    ├── next.config.ts        Tailwind-Anbindung, kein Vorab-Rendering
    └── src/
        ├── proxy.ts          Türsteher (läuft vor jeder Seite)
        ├── app/              Seiten (Ordnername = Adresse)
        ├── components/       Bausteine (Formulare, Buttons, …)
        ├── i18n/messages/    Alle Texte: de.json, en.json
        └── lib/              Logik: Supabase-Verbindung, Anmeldung, Wiki
```

## Wiki (WICH-1.2)
- Seiten liegen in der Datenbank (`pages`), nicht als Dateien. `docs/` im Repo ist die Quelle für den ersten Import.
- Anzeige: **Markdown** → formatierte Seite (Tabellen, Code, Links) mit `react-markdown`; **Mermaid**-Blöcke werden im Browser als Diagramm gezeichnet.
- Roh-HTML in Seiten wird **nicht** ausgeführt (Schutz vor eingeschleustem Code).
- Seitenbaum links, Brotkrumen oben, „Zuletzt geändert“ und „Sichtbar für“ im Kopf jeder Seite.
- **Editor:** BlockNote (Block-Editor wie Notion/Confluence), speichert Markdown + Editor-Format. Eigene Liste der Code-Sprachen inkl. **Mermaid** – sonst gingen Diagramme beim Bearbeiten verloren.
- **Bearbeiten mit Freigabe:** Admins direkt; alle anderen über Vorschläge (siehe [Wiki benutzen](/wiki/ueberblick/wiki-benutzen)).

## Sprachen (Deutsch / Englisch)
- Alle Texte stehen in `web/src/i18n/messages/de.json` und `en.json` – **nie direkt im Code**.
- Die Wahl wird im Cookie `lang` gespeichert; Standard ist Deutsch.
- Fehlt ein Text auf Englisch, schlägt der Build fehl (Absicht: keine leeren Buttons).
$wiki$, 'published', 2)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('e199a8e7-d7b9-5088-90f0-52ec9aeef8b8', 'dd4e2084-1527-582c-a4bc-8e3e5235e2ad', 'entwicklung/einrichtung', $wiki$Entwicklungsumgebung einrichten$wiki$, $wiki$Für neue Entwickler:innen – Schritt für Schritt auf einem Windows-Firmengerät.

## Voraussetzungen
| Programm | Wofür | Installation |
|---|---|---|
| **Node.js 26 (LTS)** | Führt die App aus; enthält `npm` (wie `pip`) und `npx` | `winget install OpenJS.NodeJS.LTS` oder nodejs.org |
| **Git** | Versionsverwaltung | git-scm.com |
| **VS Code** | Editor, Git-Bedienung | code.visualstudio.com |
| **Authenticator-App** | Login in die App | Microsoft / Google Authenticator auf dem Handy |

Danach VS Code **komplett schließen und neu öffnen**, sonst findet das Terminal `node` nicht.

### Python-Vergleich
| Python | Node (dieses Projekt) |
|---|---|
| `venv/` | `web/node_modules/` (automatisch, nie hochladen) |
| `requirements.txt` | `web/package.json` |
| `pip freeze` | `web/package-lock.json` (exakte Versionen, wird hochgeladen) |
| `pip install -r …` | `npm ci` |

## Einmalig einrichten
1. **Git-Identität** (Terminal):
   ```bash
   git config --global user.name "Vorname Nachname"
   git config --global user.email "name@wich-immobilien.de"
   ```
2. **Repo klonen:** VS Code → `Ctrl+Shift+P` → *Git: Clone* → Repo `intern-wich-immobilien`
3. **Branch wählen:** unten links → `wich-1-dokumentation` (oder der aktuelle Ticket-Branch)
4. **Pakete installieren:**
   ```bash
   cd web
   npm ci
   ```
5. **Schlüssel eintragen:** `web/.env.example` kopieren → als `web/.env` speichern → Werte aus dem Passwort-Manager:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<projekt-id>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
   SITE_URL=http://localhost:3000
   ```
   - Ohne `/` am Ende, ohne Anführungszeichen, ohne Leerzeichen.
   - **Nie** den Secret Key (`sb_secret_…`) eintragen.
6. **Freischalten lassen:** Ein Admin trägt deine E-Mail in die Freigabeliste ein
   (siehe [Benutzer verwalten](/wiki/admin/benutzer-verwalten)).

## Jeden Tag
```bash
cd web
npm run dev
```
→ http://localhost:3000 · Beenden: `Ctrl+C` im Terminal.

Das Terminal muss in `…\web>` stehen. Steht es woanders: `cd web`.

## Neues Paket hinzufügen
```bash
npm install paketname
```
Trägt es automatisch in `package.json` und `package-lock.json` ein – beide Dateien committen.
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('23363ccf-b2fc-5908-ac57-9be680d13a55', 'dd4e2084-1527-582c-a4bc-8e3e5235e2ad', 'entwicklung/fehlerbehebung', $wiki$Fehlerbehebung – bekannte Probleme$wiki$, $wiki$Probleme, die beim Aufbau aufgetreten sind – mit Ursache und Lösung.

| Meldung / Symptom | Ursache | Lösung |
|---|---|---|
| `node : The term 'node' is not recognized` | Node nicht installiert oder VS Code nicht neu gestartet | Node installieren, VS Code komplett schließen und öffnen, notfalls PC neu starten |
| `git: 'HEAD' is not a commit and a branch … cannot be created` | Neues Repo ohne ersten Commit | Erst auf `main` einen Commit (README + .gitignore) machen und pushen, dann Branch anlegen |
| `Make sure you configure your "user.name" and "user.email"` | Git-Identität fehlt | `git config --global user.name/user.email` (siehe Einrichtung) |
| `npm error enoent Could not read package.json` | Terminal steht im falschen Ordner | `cd web` |
| `npm error Missing script: "dev"` | `create-next-app` lief nicht durch, `package.json` ist fast leer | `web` umbenennen, `create-next-app` neu ausführen, eigene Dateien zurückkopieren |
| `create-next-app` verweigert den Ordner | Ordner ist nicht leer | App im eigenen Unterordner `web/` anlegen |
| App ohne Design (nur schwarze Schrift) | Tailwind-Anbindung in `next.config.ts` fehlt | `turbopack.rules["*.css"]` mit `@tailwindcss/turbopack` muss in `next.config.ts` stehen. **Generierte Konfigurationsdateien nie komplett ersetzen, nur ergänzen** |
| `Route "/": Next.js encountered runtime data during prerendering` | Next.js 16 will Seiten vorab bauen, unsere hängen aber vom Nutzer ab | `cacheComponents: false` in `next.config.ts` |
| Roter Punkt „Keine Verbindung zur Datenbank“, im Terminal fehlt `- Environments: .env` | `.env` liegt nicht in `web/` oder heißt falsch | Datei muss genau `web/.env` heißen; nach Änderung App neu starten |
| Browser: `DNS_PROBE_FINISHED_NXDOMAIN` für `xxxx.supabase.co` | Platzhalter statt echter Projekt-URL | Echte URL: Supabase → Project Settings → Data API |
| `Cannot read properties of undefined (reading 'setup')` | `de.json`/`en.json` beim Kopieren nicht ersetzt | Texte-Dateien aus dem Update erneut kopieren, „Ersetzen“ wählen |
| „Der Link ist ungültig oder abgelaufen“ | Alte E-Mail-Vorlage / Link schon benutzt / Scanner | Vorlagen mit `/auth/bestaetigen` speichern; neue E-Mail anfordern |
| Registrierung: „Etwas ist schiefgelaufen“ | E-Mail-Versand fehlgeschlagen (Status 500) | Supabase → Logs → Auth → Eintrag → Raw → `error` lesen |
| Supabase-Log: `525 "5.7.1 Unauthorized IP address"` | Brevo blockiert unbekannte IP-Adressen für SMTP | Brevo → Security → Authorized IPs → **SMTP keys** deaktivieren |
| Brevo-Log: „Sent“, dann „Error“ | Domain nicht bei Brevo authentifiziert | DKIM-Einträge bei ALL-INKL, Domain in Brevo authentifizieren |
| Keine E-Mail bei erneuter Registrierung | Konto existiert schon → Supabase schickt bewusst nichts | Anmelden oder Nutzer in Supabase löschen und neu registrieren |
| Gelber Hinweis `Using the user object as returned from supabase.auth.getSession()…` | Supabase-Hinweis beim Lesen des Authenticator-Status | Harmlos – der Türsteher prüft vorher mit `getClaims()` |
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('87ac69c0-0f2c-5891-b27d-3af78cedb2c3', '2566bfcf-efd0-57f6-84c4-df4c27c0c939', 'betrieb/e-mail-versand', $wiki$E-Mail-Versand (Supabase + Brevo)$wiki$, $wiki$```mermaid
flowchart LR
  A[App] -->|"Bitte E-Mail senden"| S[Supabase Auth]
  S -->|SMTP, Port 587| B[Brevo]
  B -->|"signiert mit DKIM<br/>für wich-immobilien.de"| M[Postfach der Person]
  D[DNS ALL-INKL] -. "DKIM: Brevo darf senden" .-> M
```

## 1. Supabase → URL-Einstellungen
**Authentication → URL Configuration**

| Feld | Wert (Entwicklung) |
|---|---|
| Site URL | `http://localhost:3000` |
| Redirect URLs | `http://localhost:3000/**` |

Beim Livegang: echte Adresse eintragen und `SITE_URL` in der `.env` anpassen.

## 2. Supabase → SMTP
**Authentication → Emails → SMTP Settings** (gilt pro Projekt)

| Feld | Wert |
|---|---|
| Enable custom SMTP | an |
| Sender email | `it@wich-immobilien.de` |
| Sender name | `Wich Intern` |
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | SMTP-Login aus Brevo (Settings → SMTP & API) |
| Password | SMTP-Schlüssel aus Brevo (`xsmtpsib-…`, im Passwort-Manager) |

Rate Limits: **Authentication → Rate Limits** → E-Mails: 30 pro Stunde.

## 3. Brevo
- **Absender** `it@wich-immobilien.de` bestätigt.
- **Settings → Security → Authorized IPs:** SMTP keys = **deaktiviert** (Supabase sendet von wechselnden IPs),
  API keys = **aktiviert**.
- **Domain `wich-immobilien.de` authentifiziert** am 17.11.2026.
- Kontrolle: **Transactional → Logs** zeigt jede E-Mail mit Status.

## 4. DNS bei ALL-INKL
KAS → Tools → DNS-Einstellungen → `wich-immobilien.de`

| Name | Typ | Wert | Zweck |
|---|---|---|---|
| *(leer = @)* | TXT | `brevo-code:…` | Nachweis, dass die Domain uns gehört |
| `brevo1._domainkey` | CNAME | `b1.wich-immobilien-de.dkim.brevo.com.` | DKIM-Signatur |
| `brevo2._domainkey` | CNAME | `b2.wich-immobilien-de.dkim.brevo.com.` | DKIM-Signatur |
| `_dmarc` | TXT | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` | **Geändert** am 17.11.2026, vorher `v=DMARC1; p=none;` |

**Rückgängig machen:** Die drei Brevo-Einträge löschen und `_dmarc` wieder auf `v=DMARC1; p=none;` setzen.
`p=none` bedeutet: Es wird nichts blockiert; `rua` schickt nur Statistiken (keine Inhalte) an Brevo.

## 5. E-Mail-Vorlagen (Deutsch)
**Authentication → Emails → Templates**

### „Confirm signup“
**Subject:**
```
Bitte bestätige deine E-Mail-Adresse – Wich Intern
```
**Body (Source):**
```html
<h2>E-Mail-Adresse bestätigen</h2>
<p>Hallo,</p>
<p>bitte bestätige deine E-Mail-Adresse für <strong>Wich Intern</strong>, die interne Plattform der Wich Immobilien GmbH.</p>
<p><a href="{{ .SiteURL }}/auth/bestaetigen?token_hash={{ .TokenHash }}&type=email&next=/">E-Mail-Adresse bestätigen</a></p>
<p>Wenn du dich nicht registriert hast, kannst du diese E-Mail ignorieren.</p>
<hr>
<p style="color:#666;font-size:12px">Please confirm your email address for Wich Intern using the link above.</p>
```

### „Reset password“
**Subject:**
```
Neues Passwort festlegen – Wich Intern
```
**Body (Source):**
```html
<h2>Neues Passwort festlegen</h2>
<p>Hallo,</p>
<p>du hast ein neues Passwort für <strong>Wich Intern</strong> angefordert.</p>
<p><a href="{{ .SiteURL }}/auth/bestaetigen?token_hash={{ .TokenHash }}&type=recovery&next=/passwort-neu">Neues Passwort festlegen</a></p>
<p>Wenn du das nicht warst, kannst du diese E-Mail ignorieren. Dein Passwort bleibt unverändert.</p>
<hr>
<p style="color:#666;font-size:12px">Use the link above to set a new password for Wich Intern. If you did not request this, ignore this email.</p>
```

## 6. Fehlersuche
1. **Supabase → Logs → Auth** → Eintrag zur Uhrzeit öffnen → **Raw** → Feld `error`
2. **Brevo → Transactional → Logs** → Status der E-Mail (Sent / Delivered / Error)
3. Bekannte Fehler: siehe [Fehlerbehebung](/wiki/entwicklung/fehlerbehebung)
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('96de9ff3-1115-534f-ba8c-6a2639dae7a1', '2566bfcf-efd0-57f6-84c4-df4c27c0c939', 'betrieb/konten-und-dienste', $wiki$Konten und Dienste$wiki$, $wiki$Alle Konten laufen über **Firmen-E-Mail und Firmenzahlung**. Zugangsdaten und Schlüssel stehen
**ausschließlich im Passwort-Manager** – nie hier.

| Dienst | Wofür | Konto / Projekt | Plan / Kosten | Wichtige Einstellungen |
|---|---|---|---|---|
| **GitHub** | Code, Versionen | Repo `intern-wich-immobilien` (privat) | kostenlos | 2FA an; Branch `wich-1-dokumentation` |
| **Supabase** | Anmeldung + Datenbank | Projekt **wich-dev** (Frankfurt) | Free | Hook „Before User Created“ an; E-Mail-Bestätigung an; TOTP an; Passwort min. 12; Custom SMTP über Brevo |
| **Brevo** | System-E-Mails | Absender `it@wich-immobilien.de` | Free (300 E-Mails/Tag) | Domain authentifiziert; IP-Sperre für SMTP-Schlüssel aus, für API-Schlüssel an |
| **ALL-INKL** | Domain, DNS, Postfächer | `wich-immobilien.de` | bestehend | DNS-Einträge für Brevo (siehe [E-Mail-Versand](/wiki/betrieb/e-mail-versand)) |
| **OpenRouter** | KI-Modelle (ab WICH-1.3) | Firmenkonto | Business (8 % Gebühr auf Guthaben, kein Abo) | **ZDR only**; Guardrail „EU only – Wich“ (Region Europa) für den ganzen Workspace; Adresse `eu.openrouter.ai`; DPA angefragt |
| **Cloudflare** | Hosting (später) | Firmenkonto | Free | noch nicht genutzt |
| **onOffice** | CRM | API-Benutzer angelegt, Token + Secret vorhanden | enterprise | noch **nicht** angebunden (Phase 2, vorher Freigabe Niclas) |

## Supabase-Projekte
| Projekt | Zweck | Daten |
|---|---|---|
| `wich-dev` | Entwicklung und Test | nur Testdaten |
| `wich-prod` | Live-Betrieb (später anlegen) | echte Daten |

## Wer hat Zugriff?
| Dienst | Admin-Zugang |
|---|---|
| GitHub, Supabase, Brevo, OpenRouter, Cloudflare | Caleb |
| ALL-INKL (KAS), onOffice | Niclas, Caleb |

> Beim Ausscheiden einer Person: Zugänge in **allen** Diensten oben prüfen und entfernen.
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('38145c78-2028-5811-88a0-11ca0473ccb7', '94e5d3a6-c22f-552d-8639-b53129847394', 'admin/authenticator-zuruecksetzen', $wiki$Authenticator einer Person zurücksetzen$wiki$, $wiki$**Wann?** Handy verloren, neues Handy oder Authenticator-App gelöscht.

**Wer?** Nur Admins. Vorher sicherstellen, dass die Anfrage **wirklich von der Person selbst** kommt
(persönlich oder per Anruf) – sonst könnte jemand Fremdes ein Konto übernehmen.

## Schritte
Supabase → **SQL Editor** → **New query** → E-Mail-Adresse ersetzen → **Run**:
```sql
-- 1) Protokolleintrag
insert into public.audit_log (action, entity, entity_id, details)
select 'mfa_reset_by_admin', 'user', u.id::text, jsonb_build_object('email', u.email)
from auth.users u
where u.email = 'person@wich-immobilien.de';

-- 2) Authenticator entfernen
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'person@wich-immobilien.de');
```
Danach: Bei der nächsten Anmeldung erscheint automatisch **„Authenticator-App einrichten“** mit neuem QR-Code.

## Prüfen
```sql
select u.email, f.factor_type, f.status, f.created_at
from auth.mfa_factors f join auth.users u on u.id = f.user_id
order by f.created_at desc;
```

> Später wird dafür ein Button in der Admin-Seite gebaut.
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('1cef0a28-d868-587b-8323-3898b6a7694c', '94e5d3a6-c22f-552d-8639-b53129847394', 'admin/benutzer-verwalten', $wiki$Benutzer verwalten$wiki$, $wiki$Bis es eine Admin-Seite in der App gibt, laufen diese Handgriffe über den
**Supabase SQL Editor** (Projekt auswählen → SQL Editor → New query → Run).
Jede Änderung landet automatisch im Protokoll.

## Neue Person freischalten
```sql
insert into public.allowed_emails (email, full_name, roles)
values ('vorname.nachname@wich-immobilien.de', 'Vorname Nachname', '{sales}');
```
- E-Mail **kleingeschrieben**.
- Rollen: `admin`, `management`, `sales`, `office` – mehrere so: `'{sales,office}'`. `everyone` kommt automatisch dazu.
- Danach der Person sagen: unter `/registrieren` ein Konto anlegen, E-Mail bestätigen, Authenticator einrichten.

## Rolle hinzufügen / entfernen (bestehendes Konto)
```sql
-- hinzufügen
insert into public.user_roles (user_id, role)
select id, 'office' from public.profiles where email = 'vorname.nachname@wich-immobilien.de';

-- entfernen
delete from public.user_roles
where role = 'office'
  and user_id = (select id from public.profiles where email = 'vorname.nachname@wich-immobilien.de');
```

## Person scheidet aus
1. Aus der Freigabeliste entfernen (kann sich nicht neu registrieren):
   ```sql
   delete from public.allowed_emails where email = 'vorname.nachname@wich-immobilien.de';
   ```
2. Supabase → **Authentication → Users** → Person → **⋮ → Delete user**
   (Profil und Rollen werden mitgelöscht, das Protokoll bleibt erhalten).
3. Zugänge in allen anderen Diensten prüfen (siehe [Konten und Dienste](/wiki/betrieb/konten-und-dienste)).

## Überblick: wer hat welche Rollen?
```sql
select p.email, p.full_name, p.is_active, array_agg(ur.role order by ur.role) as rollen
from public.profiles p
left join public.user_roles ur on ur.user_id = p.id
group by p.email, p.full_name, p.is_active
order by p.email;
```

## Protokoll ansehen
```sql
select at, action, entity, entity_id
from public.audit_log
order by at desc
limit 50;
```
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('c4fb6be7-2db5-5e83-a306-dc9b7c6c39f0', 'a448b058-cd65-54a2-9107-f63223ace20c', 'entscheidungen/entscheidungslog', $wiki$Entscheidungslog$wiki$, $wiki$Jede wichtige Entscheidung in einer Zeile: **was**, **warum**, **wer**. Neueste oben.

| Datum | Entscheidung | Begründung | Entschieden von |
|---|---|---|---|
| 18.11.2026 | Wiki ist ab jetzt die Quelle der Doku; Doku-Updates überschreiben nur unbearbeitete Seiten | Änderungen im Wiki dürfen nie durch Entwickler-Updates verloren gehen | Caleb |
| 18.11.2026 | Vorschläge für neue Seiten unter jeder lesbaren Seite | Jeder kann Wissen beitragen; Admin entscheidet bei der Freigabe | Caleb |
| 18.11.2026 | Auch Änderungen an bestehenden Seiten brauchen Freigabe; alte Version bleibt bis dahin online | Qualität und Kontrolle; Fehler gehen nicht sofort live | Caleb |
| 18.11.2026 | Bearbeiten nur im eigenen Bereich (Rolle als Bereichs-Bearbeiter) oder eigene Seiten | Vertrieb ändert keine Technik-Seiten und umgekehrt | Caleb |
| 18.11.2026 | Vorerst keine Team-Bereiche (Vertrieb, Office …); Admins legen sie bei Bedarf an | Erst Inhalte, dann Struktur | Caleb |
| 18.11.2026 | Code-Sprachen im Editor fest definiert inkl. Mermaid; Code-Blöcke ohne Sprache werden zu „text“ | BlockNote lehnt unbekannte Sprachen ab – Diagramme sollen beim Bearbeiten erhalten bleiben | Caleb |
| 17.11.2026 | Wiki-Adressen über `path` (z. B. `/wiki/admin/benutzer-verwalten`) | Lesbare, teilbare Links; passt zum Seitenbaum | Caleb |
| 17.11.2026 | Seiteninhalt als Markdown (+ Editor-Format ab Update 2) | Markdown ist lesbar, durchsuchbar und ideal für den KI-Chat | Caleb |
| 17.11.2026 | Doku aus `docs/` als erster Wiki-Inhalt importiert | Wiki ist ab Tag 1 gefüllt | Caleb |
| 17.11.2026 | Bilder in Supabase Storage (privat, gleiche Rechte wie die Seite) | Keine Zusatzkosten, Zugriffsschutz wie bei Seiten | Caleb |
| 17.11.2026 | Zeichnungen: Mermaid (technisch) + Excalidraw (freies Zeichnen) | Entwickler schreiben Diagramme als Text, alle anderen zeichnen frei | Caleb |
| 17.11.2026 | Editor: Block-Editor wie Confluence/Notion (BlockNote) | Ohne Vorkenntnisse bedienbar, kostenlos, Open Source | Caleb |
| 17.11.2026 | Dokumentation laufend mit jedem Update; Update erst fertig mit Doku | Niemand muss nachfragen; Vorgabe aus Niclas’ Arbeitsweise | Caleb |
| 17.11.2026 | `_dmarc` um `rua=mailto:rua@dmarc.brevo.com` ergänzt | Von Brevo für die Authentifizierung verlangt; `p=none` bleibt, Zustellung unverändert, rückgängig machbar | Caleb (Info an Niclas) |
| 17.11.2026 | Domain `wich-immobilien.de` bei Brevo authentifiziert (DKIM) | Sonst lehnen Empfänger-Server E-Mails im Namen der Domain ab | Caleb (Info an Niclas) |
| 17.11.2026 | E-Mail-Versand über **Brevo** statt ALL-INKL-SMTP | ALL-INKL-SMTP ließ sich nicht verbinden; Brevo ist für System-E-Mails gebaut, EU, kostenloser Plan | Caleb |
| 17.11.2026 | Brevo: IP-Sperre nur für SMTP-Schlüssel aus | Supabase sendet von wechselnden IPs; API-Schlüssel bleiben geschützt | Caleb |
| 17.11.2026 | Absender `it@wich-immobilien.de` statt `noreply@` | Bestehendes IT-Postfach, nur interne Empfänger | Caleb |
| 17.11.2026 | Button „E-Mail erneut senden“ mit 60 s Wartezeit | Supabase erlaubt 1 E-Mail pro Minute und Person | Caleb |
| 17.11.2026 | E-Mail-Links öffnen eine Seite mit Bestätigen-Button | Sicherheitsfilter (Microsoft Defender) verbrauchen sonst den Einmal-Link | Caleb |
| 17.11.2026 | Authenticator-Pflicht für alle; Verlust → Admin setzt zurück | Schutz gegen gestohlene Passwörter; Backup-Codes gehen ebenso verloren | Caleb |
| 17.11.2026 | Passwort mindestens 12 Zeichen | Aktuelle Empfehlung | Caleb |
| 17.11.2026 | Seitenadressen auf Deutsch (`/anmelden` …) | Deutsch ist Arbeitssprache | Caleb |
| 17.11.2026 | Next.js: `cacheComponents: false` | Interne App, jede Seite hängt vom Nutzer ab; einfacherer Code | Caleb |
| 17.11.2026 | Node.js **26 LTS** | Aktuelle LTS (Support bis 04/2029); Node 22 endet 04/2027 | Caleb |
| 17.11.2026 | App im Ordner `web/`, Datenbank in `supabase/` | Saubere Trennung; Setup-Tool braucht leeren Ordner | Caleb |
| 17.11.2026 | Schlüssel-Datei heißt `web/.env` | Teamkonvention | Caleb |
| 17.11.2026 | Code und Dateinamen Englisch, App und Doku Deutsch (+ Englisch-Umschalter für die ganze App) | Entwickler-Standard + Arbeitssprache | Caleb |
| 17.11.2026 | Login: E-Mail-Freigabeliste + Passwort + Authenticator statt Microsoft-Login | Volle Kontrolle, keine Microsoft-App-Registrierung nötig | Caleb |
| 17.11.2026 | Zwei Supabase-Projekte: `wich-dev` und (später) `wich-prod` | Tests verändern nie echte Daten | Caleb |
| 17.11.2026 | Ein Branch pro großem Ticket; Merge in `main` nach Abnahme | `main` bleibt immer lauffähig | Caleb |
| 17.11.2026 | Tickets als nummerierte Aufgaben in onOffice | Team arbeitet bereits in onOffice; Projekte-Modul nicht freigeschaltet | Caleb |
| 17.11.2026 | Updates als ZIP, Dateinamen bleiben gleich | Git verwaltet Versionen | Caleb |
| 16.11.2026 | Plattform selbst bauen statt Langdock | Volle Kontrolle, keine Kosten pro Nutzer, Anbindung an eigene Daten | Caleb |
| 16.11.2026 | KI über OpenRouter (Business, ZDR, nur EU) | Ein Schlüssel für mehrere Modelle; Datenschutz durch EU-Routing und keine Speicherung | Caleb / Niclas |
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('909e3ce2-a6a6-5fc6-b804-864c4edf913a', 'a448b058-cd65-54a2-9107-f63223ace20c', 'entscheidungen/offene-punkte', $wiki$Offene Punkte$wiki$, $wiki$| # | Punkt | Wer | Wann |
|---|---|---|---|
| 1 | **Info an Niclas:** Brevo (neuer Dienst, kostenlos), DNS-Einträge, DMARC-Ergänzung | Caleb | sofort |
| 2 | Brevo: Auftragsverarbeitungsvertrag (AVV) abschließen, bevor echte Mitarbeiter-E-Mails darüber laufen | Caleb / Niclas | vor Livegang |
| 3 | OpenRouter: unterschriebenes DPA ablegen | Caleb | vor WICH-1.3 |
| 4 | DNS-Fund: Zeile `include:spf.easybill-mail.de` steht allein und wirkt nicht – gehört vermutlich in den SPF-Eintrag (easybill-Rechnungs-E-Mails) | Niclas / Zuständige:r easybill | nicht dringend |
| 5 | Live-Projekt `wich-prod` anlegen, Backups klären (Supabase Pro) | Caleb, Kosten → Niclas | vor Livegang |
| 6 | Hosting (Cloudflare) und Firmen-Subdomain | Caleb | WICH-1.4 |
| 7 | Admin-Seite in der App (Personen freischalten, Rollen, Authenticator zurücksetzen) statt SQL | Caleb | nach WICH-1.2 |
| 8 | Abnahme WICH-1.1 durch Niclas | Niclas | mit WICH-1.4 |
| 10 | WICH-1.2 Update 3–4: Bilder + Excalidraw, Zugriff und Bereichs-Bearbeiter in der Oberfläche einstellen, Suche, Benachrichtigung bei neuen Vorschlägen | Caleb | bis 04.12.2026 |
| 9 | onOffice-Anbindung: Vorschlag an Niclas (echte Daten → Freigabe nötig) | Caleb | Phase 2 |
$wiki$, 'published', 1)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.pages (id, parent_id, path, title, content_md, status, position)
values ('61f15e59-f9a4-571b-9152-c2930f532a07', '60301d90-12a2-52d9-95d6-5ba0daa4d1c2', 'vorlagen/seitenvorlage', $wiki$Seitentitel$wiki$, $wiki$**Worum geht es?** Ein bis zwei Sätze: Was steht auf dieser Seite, für wen ist sie?

## Kurz und knapp
- Das Wichtigste in 3 Punkten

## Schritt für Schritt
1. …
2. …

## Bild oder Diagramm (optional)
```mermaid
flowchart LR
  A[Schritt 1] --> B[Schritt 2]
```
Screenshot einbinden (in der Plattform: Bild einfügen; in Git so):
```markdown
![Beschreibung des Screenshots](../bilder/bereich/dateiname.png)
```

## Häufige Fragen / Probleme
| Frage / Problem | Antwort / Lösung |
|---|---|
| … | … |

## Verwandte Seiten
- [Startseite](/wiki/start)
$wiki$, 'published', 0)
on conflict (path) do update
  set title = excluded.title, content_md = excluded.content_md
  where public.pages.updated_by is null and public.pages.created_by is null;

insert into public.page_access (page_id, role) values ('8bf3944f-3a22-552c-9dc3-3c6d95cf71d1', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('29e25308-ba32-5255-9794-aa72196a83ce', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('07585a13-4f1f-567c-8c10-35f7b314e3c5', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('dd4e2084-1527-582c-a4bc-8e3e5235e2ad', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('2566bfcf-efd0-57f6-84c4-df4c27c0c939', 'admin') on conflict do nothing;
insert into public.page_access (page_id, role) values ('94e5d3a6-c22f-552d-8639-b53129847394', 'admin') on conflict do nothing;
insert into public.page_access (page_id, role) values ('a448b058-cd65-54a2-9107-f63223ace20c', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('60301d90-12a2-52d9-95d6-5ba0daa4d1c2', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('8f34fb6e-39ca-5fcb-bd37-fb8c159cc163', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('e4c64c3b-c821-5457-82cb-cbb2b85fd207', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('ba3072f2-383a-506b-9f65-4f373f19fc7d', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('b03f7a02-67ed-5715-9f79-eeb7a320b135', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('5350e721-db71-5f93-b60e-1ea843f08dec', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('a5d2abd7-0aae-5805-a321-58522dba7ed6', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('878a2cf2-ee28-5c4d-ba0b-14d1a9c98e44', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('e199a8e7-d7b9-5088-90f0-52ec9aeef8b8', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('23363ccf-b2fc-5908-ac57-9be680d13a55', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('87ac69c0-0f2c-5891-b27d-3af78cedb2c3', 'admin') on conflict do nothing;
insert into public.page_access (page_id, role) values ('96de9ff3-1115-534f-ba8c-6a2639dae7a1', 'admin') on conflict do nothing;
insert into public.page_access (page_id, role) values ('38145c78-2028-5811-88a0-11ca0473ccb7', 'admin') on conflict do nothing;
insert into public.page_access (page_id, role) values ('1cef0a28-d868-587b-8323-3898b6a7694c', 'admin') on conflict do nothing;
insert into public.page_access (page_id, role) values ('c4fb6be7-2db5-5e83-a306-dc9b7c6c39f0', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('909e3ce2-a6a6-5fc6-b804-864c4edf913a', 'everyone') on conflict do nothing;
insert into public.page_access (page_id, role) values ('61f15e59-f9a4-571b-9152-c2930f532a07', 'everyone') on conflict do nothing;
