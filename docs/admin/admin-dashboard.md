---
titel: "Admin-Dashboard"
pfad: "/wiki/admin/admin-dashboard"
sichtbar_fuer: "admin"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-18"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-18"
version: 1
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Admin-Dashboard
**Worum geht es?** Unter **Admin** (oben in der Navigation, nur für die Rolle Admin) verwalten Admins Personen und Zugriff und sehen, **wer was wann geändert hat** – mit Namen. WICH-1.4.

**Wer?** Alle Personen mit der Rolle **Admin** (derzeit Niclas und Caleb). Weitere Admins: unter *Personen* die Rolle „Admin“ geben.

## Die vier Reiter
| Reiter | Inhalt |
|---|---|
| **Übersicht** | Aktive Personen, Admins, offene Einladungen, Anmeldungen (7 Tage), Änderungen (7 Tage), Seiten, 🔒 Bereiche, offene Vorschläge; KI-Chat: Fragen, Personen, Chats, Tokens, **verbrauchtes/übriges Guthaben** des OpenRouter-Schlüssels; letzte Aktivitäten |
| **Personen** | Person **einladen** (Name, E-Mail, Rollen) · Liste mit Rollen, letzter Anmeldung, Authenticator ✓/fehlt, Änderungen der letzten 30 Tage · offene Einladungen entfernen |
| **Personen → Name** | **Rollen** ändern · **Deaktivieren** (sofort abgemeldet, keine Anmeldung mehr) / wieder aktivieren · **Authenticator zurücksetzen** · welche Seiten die Person sieht · was sie geändert hat |
| **Wer sieht was** | Alle Seiten mit „Sichtbar für“ und „Bereich bearbeiten“, Knopf **Ändern** öffnet die Zugriffs-Einstellungen der Seite |
| **Aktivitäten** | Alles, was geändert wurde, mit Name und Zeit; Filter nach Person |

## Regeln
- **Zugriff vergeben dürfen nur Admins.** Wer eine Seite sehen und bearbeiten darf, darf deshalb noch keinen Zugriff vergeben – auch nicht Mitglieder eines 🔒 Bereichs. In 🔒 Bereichen: nur Admins, die selbst eingetragen sind.
- Jede wichtige Handlung steht mit **Namen** in den Aktivitäten: Seiten angelegt/geändert/verschoben, Zugriff gegeben/entzogen, Rollen, Einladungen, Freigaben/Ablehnungen, Deaktivieren, Authenticator zurückgesetzt.
- Schutz vor Aussperren: Niemand kann sich selbst die Admin-Rolle entziehen oder sich selbst deaktivieren; es bleibt immer mindestens ein aktiver Admin. Den eigenen Authenticator setzt ein anderer Admin zurück.

## Was das Dashboard bewusst NICHT zeigt
- **Keine Chat-Inhalte** und **keine KI-Nutzung pro Person** – nur Summen für alle (Entscheidung 18.11.).
- **Keine Lesezugriffe** („wer hat welche Seite angesehen“).
- **🔒 Bereiche, in die der Admin nicht eingetragen ist:** nur die Anzahl – keine Namen, keine Inhalte, in den Aktivitäten nur „hat etwas in einem 🔒 Bereich geändert“.

> **Transparenz:** Die Mitarbeitenden werden in der Anleitung (WICH-1.4) informiert, was aufgezeichnet wird: Anmeldezeit und Änderungen mit Namen. Gibt es einen Betriebsrat, vorher mit ihm abstimmen (§ 87 BetrVG).

## Person einladen – Ablauf
1. *Personen* → **Person einladen**: Name, Firmen-E-Mail, Rollen → **Einladen**.
2. Der Person Bescheid geben: unter `/registrieren` mit genau dieser Adresse registrieren, E-Mail bestätigen, Authenticator einrichten.
3. Sie erscheint dann unter *Personen*; die Einladung verschwindet aus „Offene Einladungen“.

## Technik
`supabase/migrations/0013_admin_dashboard.sql`: `admin_overview`, `admin_users`, `admin_invites`, `admin_invite`, `admin_remove_invite`, `admin_set_roles`, `admin_set_active`, `admin_reset_mfa`, `admin_page_access`, `admin_hidden_vaults`, `admin_user_pages`, `admin_activity` – alle nur für Admins mit Authenticator-Code. Guthaben: OpenRouter `GET /api/v1/key` (nur der Schlüssel wird gesendet, 5 Min. zwischengespeichert). Oberfläche: `web/src/app/admin/…`.

Getestet am 18.11.2026 (lokale Postgres-Kopie): Nicht-Admin bekommt nichts; Mitglied eines 🔒 Bereichs ohne Admin-Rolle kann keinen Zugriff mehr vergeben; Einladen, Rollen, Deaktivieren (Sperre + Abmeldung), Authenticator zurücksetzen; Selbst-Aussperren abgewiesen; 🔒 Bereiche des Admins ohne Eintrag erscheinen nur als Anzahl.

