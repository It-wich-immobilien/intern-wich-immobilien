# intern-wich-immobilien

Interne Plattform der Wich Immobilien GmbH: Dokumentation, Onboarding, KI-Chat.

## Regeln
- Nur Firmenkonten, Firmengeräte, Firmenzahlung.
- Keine Schlüssel oder Passwörter im Code – nur in `.env.local` und im Passwort-Manager.
- Entwicklung nur auf **wich-dev** mit Testdaten.

## Arbeitsweise
- Großes Ticket = ein Branch, z. B. `wich-1-dokumentation`
- Teilaufgaben (WICH-1.1, 1.2 …) = Commits auf diesem Branch
- Commit-Nachricht: `WICH-1.1 Update 1: Datenbank-Grundlage`
- Merge in `main` erst nach Abnahme durch Niclas

## Ordner
| Ordner | Inhalt |
|---|---|
| `supabase/migrations/` | Datenbank-Änderungen, nummeriert (`0001_…`, `0002_…`) |

## Änderungen
Siehe `CHANGELOG.md`.
