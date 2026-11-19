---
titel: "Datenbank, Rollen und Zugriffsrechte"
pfad: "/wiki/architektur/datenbank"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 12
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Datenbank, Rollen und Zugriffsrechte
Quellen: `supabase/migrations/0001_foundation.sql` (Login, Rollen) · `0002_wiki.sql` (Wiki) · `0003_wiki_import_docs.sql` (Import der Doku)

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
| `roles` | Rollen: `admin`, `management` (Geschäftsführung), `bizdev` (Business Development), `marketing`, `akquise`, `sales` (Verkauf), `finance` (Finanzen), `hr` (Personal), `office` (Organisation), `everyone` (Alle) |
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
| `log_event()` | aus von Wich Immobilien Intern aufgerufen | Protokolliert App-Ereignisse: `login`, `logout`, `login_mfa`, `mfa_enrolled`, `email_confirmed`, `password_changed` |

## Zugriffsregeln (Row Level Security)
Die Regeln stehen **in der Datenbank**, nicht nur in Wich Immobilien Intern. Selbst bei einem Fehler in Wich Immobilien Intern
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

## Verlauf, Rückgängig, Doku-Abgleich (WICH-1.2 Update 4, `0007_wiki_verlauf.sql`)
| Spalte / Funktion | Zweck |
|---|---|
| `page_versions.created_by` | **Autor:in** der Änderung – bei freigegebenen Vorschlägen die vorschlagende Person |
| `page_versions.approved_by` | Admin, der den Vorschlag freigegeben hat |
| `page_versions.note` | Erstellt · Vorschlag freigegeben · Wiederhergestellt: Version n · Rückgängig: Version n · Doku-Update |
| `page_versions.is_doc_sync` | Version stammt aus einem Doku-Update der Entwicklung (Basis für den Konflikt-Check) |
| `page_change_requests.source` | `user` oder `doc-sync` (Doku-Update mit Konflikt) |
| `wiki_restore_version()` | Version wiederherstellen / Änderung rückgängig machen – Admin (in vertraulichen Bereichen: Mitglied), nur mit Authenticator-Code |
| `wiki_doc_sync()` | Doku-Update: überschreibt nur, wenn seit dem letzten Doku-Update niemand die Seite geändert hat; sonst markierter Vorschlag |

Ins Protokoll (`audit_log`) wird bei Seiten nur geschrieben **wer was** geändert hat – der Text selbst steht in `page_versions`.

## Admin-Dashboard (WICH-1.4, `0013_admin_dashboard.sql`)
| Was | Zweck |
|---|---|
| `can_manage_access` (geändert) | **Nur Admins** (in 🔒 Bereichen: eingetragene Admins) vergeben Zugriff |
| `wiki_set_confidential` (geändert) | Aufheben nur durch eingetragene Admins |
| `wiki_restore_version` (geändert) | Wiederherstellen = Bearbeiten: wer direkt ändern darf |
| `wiki_can_view_as(seite, person)` | „Sieht Person X die Seite?“ (intern, für das Dashboard) |
| `admin_*` | Übersicht, Personen, Einladen, Rollen, Aktiv/Inaktiv (sperrt Anmeldung + meldet ab), Authenticator zurücksetzen, Wer sieht was, Aktivitäten – nur Admins mit Code; Schutz vor Selbst-Aussperren |

Details: [Admin-Dashboard](../admin/admin-dashboard.md).

## KI-Chat (WICH-1.3, `0011_ki_chat.sql`)
| Was | Zweck |
|---|---|
| `ai_search_context(begriffe)` | Seiten für eine Frage (ODER-Suche, beste zuerst, max. 8000 Zeichen je Seite). **SECURITY INVOKER** + **ohne 🔒 Bereiche** |
| `ai_usage` | Nur Anzahl Fragen/Tokens pro Person und Tag; nur eigene lesbar; nach 30 Tagen gelöscht |
| `ai_chats`, `ai_messages` (`0012`) | Gespeicherte Chats; **nur die eigene Person** liest/ändert/löscht (kein Admin-Zugriff); 6 Monate unbenutzt → gelöscht |
| `ai_count_question()` (`0012`) | Frage zählen (kein Limit) + Aufräumen |
| `ai_usage.audio_seconds`, `tts_chars`, `ai_add_voice()` (`0014`) | Sprache: Sekunden erkannt / Zeichen vorgelesen pro Tag (Kosten); keine Aufnahmen |
| `ai_add_tokens(ein, aus)` | Tokens nachtragen |
| `ai_usage_totals(tage)` | Admins: Summen pro Tag für alle (keine Einzelauswertung) |

Details: [KI-Chat](./ki-chat.md).

## Suche, Verschieben, Benachrichtigungen (WICH-1.2 Update 7, `0010_wiki_suche_verschieben_hinweise.sql`)
| Was | Zweck |
|---|---|
| `wiki_search(text)` | Volltextsuche (deutsch + Wortanfänge) mit Textausschnitt. **SECURITY INVOKER** → es gelten die Zugriffsregeln der suchenden Person (🔒 inklusive) |
| `page_redirects` | Alte Adresse → Seite. Wird beim Verschieben gefüllt; `/wiki/<alt>` leitet weiter. Lesen nur, wer die Seite sehen darf |
| `wiki_move_page(seite, neue_eltern, vor)` | Verschieben/Ordnen: Admin (in 🔒 Bereichen Mitglied), Authenticator-Code; keine Schleifen; Adressen aller Unterseiten werden umgeschrieben |
| `pages_touch` (geändert) | Nur Ort/Reihenfolge geändert → zählt nicht als „bearbeitet“ |
| `wiki_doc_sync` (geändert) | Findet verschobene Seiten über die alte Adresse |
| `notifications` | Benachrichtigungen je Person; lesen nur die eigenen; schreiben nur Trigger/Funktionen |
| Trigger `change_requests_notify` | Neuer Vorschlag → Admins; freigegeben/abgelehnt → Verfasser:in; Doku-Konflikt → Admins |
| `notifications_mark_read()` | Eigene als gelesen markieren |
| `notifications_take_emails(vorschlag)` | Liefert Wich Immobilien Intern die noch nicht gemailten Benachrichtigungen **dieses** Vorschlags (nur für die Person, die ihn eingereicht/entschieden hat) und markiert sie – jede E-Mail genau einmal |

Getestet am 18.11.2026 (lokale Postgres-Kopie): Suche zeigt keine 🔒 Seiten für Nicht-Mitglieder; Verschieben samt Unterseiten, Weiterleitung, Zurückschieben; Schleife und 🔒-Grenze abgewiesen; Nicht-Admin darf nicht verschieben; Benachrichtigungen an die richtigen Personen, E-Mails nur einmal, fremde Benachrichtigungen nicht lesbar oder änderbar.

## Dateien: Bilder, PDFs, Zeichnungen (WICH-1.2 Update 6, `0009_wiki_dateien.sql`)
| Was | Zweck |
|---|---|
| Storage-Bucket `wiki-files` | **Privat**, max. 10 MB, nur PNG, JPG, WebP, GIF, PDF (+ JSON für Zeichnungen) |
| Ablage `<Seiten-ID>/<Datei-ID>.<endung>` | Ordner = Seite → Zugriff wie die Seite |
| Zeichnung `<id>.drawing.png` + `<id>.drawing.json` | Bild für die Seite + Excalidraw-Daten zum Weiterbearbeiten |
| `wiki_file_name_ok(name)` | Nur gültige Namen (keine fremden Pfade) |
| `wiki_can_read_file(name)` | Seite existiert **und** `can_view_page()` – gilt auch für 🔒 Bereiche |
| Regeln auf `storage.objects` | Lesen und Hochladen nur mit `wiki_can_read_file` und Authenticator-Code (`aal2`); **kein** Ändern, **kein** Löschen |

Auslieferung über Wich Immobilien Intern: `/wiki/datei/<Seiten-ID>/<Datei>` liest die Datei **mit dem Login der Person** –
Supabase prüft die Regeln. Antwort mit `nosniff`, Sandbox und privatem Cache (Dateien ändern sich nie).
Getestet am 18.11.2026 (lokale Postgres-Kopie): Admin kann in 🔒 Bereichen weder lesen noch hochladen;
ohne Code nichts sichtbar; falsche Namen und Dateitypen abgewiesen; Löschen/Ändern nicht möglich.

## Zugriff und vertrauliche Bereiche (WICH-1.2 Update 5, `0008_wiki_zugriff.sql`)
| Spalte / Funktion | Zweck |
|---|---|
| `pages.confidential` | Oberste Seite eines **vertraulichen Bereichs** (gilt für alle Unterseiten) |
| `page_vault_root(page)` | Nächste vertrauliche Seite über (oder gleich) dieser Seite, sonst leer |
| `is_vault_member(page)` | Angemeldete Person ist auf der obersten vertraulichen Seite namentlich eingetragen |
| `can_view_page(page)` | Vertraulich: **nur** Mitglieder (kein Admin-Vorrang). Sonst: Admin, Rolle oder Person |
| `can_direct_edit(page)` | Ändert ohne Freigabe: Admin außerhalb, Mitglied innerhalb vertraulicher Bereiche |
| `can_manage_access(page)` | Darf Zugriff einstellen (wie oben + Authenticator-Code) |
| `wiki_page_rights(page)` | Alle Rechte einer Seite für die Oberfläche in einem Aufruf |
| `wiki_set_access(...)` | Sichtbar-für-Rollen, einzelne Personen, Bereichs-Bearbeiter; optional für alle Unterseiten |
| `wiki_set_confidential(page, an/aus, personen)` | Vertraulich stellen (Admin, mind. 1 Person) / aufheben (nur Mitglied) |
| Trigger `pages_guard` | `confidential` nur über die Funktion änderbar; kein Verschieben in/aus vertraulichen Bereichen |

Weitere Regeln:
- Alle Zugriffsregeln (Seiten, Versionen, Zugriffslisten, Bearbeiter, Vorschläge) prüfen „vertraulich?“ zuerst – der Admin-Vorrang gilt nur **außerhalb**.
- In vertraulichen Bereichen gibt es **keine Vorschläge**; beim Vertraulich-Stellen werden offene zurückgezogen.
- `audit_log` speichert bei vertraulichen Seiten **keinen Titel und keinen Pfad**, nur die ID.
- `wiki_doc_sync()` und der Git-Export lassen vertrauliche Bereiche aus.
- Getestet am 18.11.2026 gegen eine lokale Postgres-Kopie: Admin sieht vertraulichen Bereich nicht (Seiten, Versionen, Protokoll-Titel), kann ihn nicht ändern oder aufheben; Mitglied (ohne Admin-Rolle) liest, ändert direkt, legt Unterseiten an; leere Personenliste und Vorschläge im Bereich werden abgewiesen.

Getestet am 17.11.2026 gegen eine lokale Postgres-Kopie: Fremde Adressen werden abgewiesen,
ohne Code ist nichts sichtbar, ein normaler Nutzer kann sich nicht selbst zum Admin machen,
das Protokoll lässt sich nicht löschen.

