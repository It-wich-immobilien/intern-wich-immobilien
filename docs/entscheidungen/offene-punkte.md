---
titel: "Offene Punkte"
pfad: "/wiki/entscheidungen/offene-punkte"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-17"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 11
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Offene Punkte
| # | Punkt | Wer | Wann |
|---|---|---|---|
| 1 | **Info an Niclas:** Brevo (neuer Dienst, kostenlos), DNS-Einträge, DMARC-Ergänzung | Caleb | sofort |
| 2 | Brevo: Auftragsverarbeitungsvertrag (AVV) abschließen, bevor echte Mitarbeiter-E-Mails darüber laufen | Caleb / Niclas | vor Livegang |
| 3 | OpenRouter: unterschriebenes DPA ablegen | Caleb | **vor Nutzung des KI-Chats durch das Team** |
| 17 | Sprache: **Freigabe durch Niclas** (neuer Dienst Mistral über OpenRouter, ca. 0,4 Cent/Min. + ca. 1 Cent/vorgelesene Antwort). Prüfen, ob Voxtral TTS über die EU-Route läuft, und eine deutsche Stimme für `OPENROUTER_TTS_VOICE` wählen | Niclas / Caleb | vor Freischaltung fürs Team |
| 16 | KI-Chat: **Freigabe Kosten durch Niclas** + **Monatslimit** für den OpenRouter-Schlüssel festlegen (einziger Kostenschutz, da kein Limit pro Person) | Niclas | vor Freischaltung fürs Team |
| 4 | DNS-Fund: Zeile `include:spf.easybill-mail.de` steht allein und wirkt nicht – gehört vermutlich in den SPF-Eintrag (easybill-Rechnungs-E-Mails) | Niclas / Zuständige:r easybill | nicht dringend |
| 5 | Live-Projekt `wich-prod` anlegen, Backups klären (Supabase Pro) | Caleb, Kosten → Niclas | vor Livegang |
| 6 | Hosting (Cloudflare) und Firmen-Subdomain | Caleb | WICH-1.4 |
| 7 | ~~Admin-Seite in Wich Immobilien Intern~~ ✔ 18.11. (Admin-Dashboard). Offen: Mitarbeitende in der Anleitung informieren, was aufgezeichnet wird (Anmeldezeit, Änderungen mit Namen); ggf. Betriebsrat | Caleb / Niclas | WICH-1.4 |
| 8 | Abnahme WICH-1.1 durch Niclas | Niclas | mit WICH-1.4 |
| 10 | WICH-1.2 fertig gebaut (18.11.): Zugriff, 🔒, Bilder/PDFs/Zeichnungen, Suche, Verschieben, Benachrichtigungen. **Abnahme durch Niclas** | Niclas | bis 04.12.2026 |
| 14 | Brevo-API-Schlüssel für App-E-Mails: IP-Sperre für API-Schlüssel – Server-IP freigeben (nach Hosting-Entscheidung) oder Sperre für API-Schlüssel aus. Bis dahin nur 🔔 | Caleb | mit Hosting (WICH-1.4) |
| 15 | `npm audit --omit=dev` vor Livegang erneut prüfen (Excalidraw-Abhängigkeiten) | Caleb | vor Livegang |
| 13 | Speicher beobachten (kostenlos: 1 GB). Ggf. später Aufräumen nicht mehr verwendeter Dateien | Caleb | monatlich |
| 11 | Vertraulich-Einstellung ist gebaut (18.11.). **Niclas entscheidet:** welche Bereiche (z. B. Personal, Teile von Finanzen) vertraulich werden und wer eingetragen wird – Niclas stellt sie selbst vertraulich oder sagt Caleb die Namen. **Grenze:** Wer Zugang zur Datenbank hat (Supabase-Konto, Secret Key, DB-Passwort – derzeit Caleb), kann technisch alles lesen. Optionen: (A) Niclas als Owner des Supabase-Projekts, Caleb ohne Zugriff auf `wich-prod`-Daten; (B) Inhalte vertraulicher Bereiche zusätzlich verschlüsseln. | Niclas | vor Nutzung Personal/Finanzen |
| 12 | Wiki-Export regelmäßig ausführen (vor jedem Push); später automatisch (geplanter Job) | Caleb | laufend |
| 9 | onOffice-Anbindung: Vorschlag an Niclas (echte Daten → Freigabe nötig) | Caleb | Phase 2 |

