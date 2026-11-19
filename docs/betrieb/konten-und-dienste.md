---
titel: "Konten und Dienste"
pfad: "/wiki/betrieb/konten-und-dienste"
sichtbar_fuer: "admin"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-18"
version: 4
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Konten und Dienste
Alle Konten laufen über **Firmen-E-Mail und Firmenzahlung**. Zugangsdaten und Schlüssel stehen
**ausschließlich im Passwort-Manager** – nie hier.

| Dienst | Wofür | Konto / Projekt | Plan / Kosten | Wichtige Einstellungen |
|---|---|---|---|---|
| **GitHub** | Code, Versionen | Repo `intern-wich-immobilien` (privat) | kostenlos | 2FA an; Branch `wich-1-dokumentation` |
| **Supabase** | Anmeldung + Datenbank + Wiki (Quelle der Doku) | Projekt **wich-dev** (Frankfurt) | Free (**keine Backups** → Wiki-Export nach Git) | Hook „Before User Created“ an; E-Mail-Bestätigung an; TOTP an; Passwort min. 12; Custom SMTP über Brevo |
| **Brevo** | System-E-Mails (Supabase über SMTP; Wiki-Benachrichtigungen über die API) | Absender `it@wich-immobilien.de` | Free (300 E-Mails/Tag) | Domain authentifiziert; IP-Sperre für SMTP-Schlüssel aus, für API-Schlüssel an (API-Schlüssel `wich-intern-app`: siehe offene Punkte) |
| **ALL-INKL** | Domain, DNS, Postfächer | `wich-immobilien.de` | bestehend | DNS-Einträge für Brevo (siehe [E-Mail-Versand](./e-mail-versand.md)) |
| **OpenRouter** | KI-Modelle (ab WICH-1.3) | Firmenkonto | Business (8 % Gebühr auf Guthaben, kein Abo) | **ZDR only**; Guardrail „EU only – Wich“ (Region Europa) für den ganzen Workspace; Adresse `eu.openrouter.ai`; DPA angefragt; App-Schlüssel `wich-intern-app` mit Monatslimit (KI-Chat) |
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

