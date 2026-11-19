---
titel: "Anmeldung und Sicherheit"
pfad: "/wiki/architektur/anmeldung-und-sicherheit"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 8
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Anmeldung und Sicherheit
## Für Nutzer in drei Sätzen
Nur freigeschaltete E-Mail-Adressen können ein Konto anlegen. Jede Anmeldung braucht
**Passwort + 6-stelligen Code** aus einer Authenticator-App. Erst dann sind Daten sichtbar.

## Registrierung (einmalig)
```mermaid
sequenceDiagram
  actor P as Person
  participant A as Wich Immobilien Intern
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
  participant A as Wich Immobilien Intern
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
| `/wiki/protokoll` | Änderungsprotokoll (alle Änderungen) | nein |
| `/wiki/freigaben` | Freigaben (nur Admins) | nein |
| `/wiki/zugriff/<id>` | Zugriff einer Seite, vertraulich stellen/aufheben (Admins; in 🔒 Bereichen Mitglieder) | nein |
| `/wiki/datei/<seite>/<datei>` | Bilder, PDFs, Zeichnungen (Zugriff wie die Seite) | nein |
| `/wiki/suche?q=…` | Suche | nein |
| `/wiki/verschieben/<id>` | Seite verschieben (Admins; in 🔒 Bereichen Mitglieder) | nein |
| `/benachrichtigungen` | Benachrichtigungen 🔔 | nein |
| `/chat` | Öffnet das KI-Chat-Fenster | nein |
| `/admin` (+ `/personen`, `/zugriff`, `/aktivitaeten`) | Admin-Dashboard (nur Admins) | nein |

## Sicherheitsmaßnahmen im Überblick
| Maßnahme | Schutz gegen |
|---|---|
| Freigabeliste + Hook | Fremde legen Konten an |
| E-Mail-Bestätigung | Registrierung mit fremder Adresse |
| Authenticator-Pflicht (TOTP) | Gestohlene Passwörter |
| Passwort min. 12 Zeichen | Erratbare Passwörter |
| Zugriffsregeln in der Datenbank (`aal2` + Rollen) | Fehler in Wich Immobilien Intern, direkter Datenbankzugriff |
| Protokoll (`audit_log`) | Unklare Änderungen – wer, was, wann |
| Vertrauliche Bereiche (nur namentlich, auch nicht Admins) | Einblick in Gehälter, Bewerbungen u. Ä. über Wich Immobilien Intern |
| Weiterleitungen nur innerhalb von Wich Immobilien Intern | Phishing über manipulierte Links |
| Neutrale Meldung bei „Passwort vergessen“ | Ausspähen, welche Adressen Konten haben |
| Max. 1 E-Mail pro Minute und Person | Missbrauch des E-Mail-Versands |

