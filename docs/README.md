---
titel: Startseite – Wich Intern Dokumentation
bereich: Start
zugriff: alle
stand: 17.11.2026
autor: Caleb James
---

# Wich Intern – Dokumentation

Willkommen! Hier steht alles zur internen Plattform der Wich Immobilien GmbH:
was sie kann, wie sie gebaut ist, wie man sie betreibt und warum sie so gebaut ist.

> **Neu im Projekt?** Lies zuerst [Projekt und Ziele](01-ueberblick/projekt-und-ziele.md),
> dann [Arbeitsweise](01-ueberblick/arbeitsweise.md) und richte dir danach die
> [Entwicklungsumgebung](03-entwicklung/einrichtung.md) ein.

## Seitenbaum

| Bereich | Seite | Für wen |
|---|---|---|
| **1 Überblick** | [Projekt und Ziele](01-ueberblick/projekt-und-ziele.md) | alle |
| | [Arbeitsweise: Tickets, Updates, Git](01-ueberblick/arbeitsweise.md) | Entwicklung |
| | [Dokumentationsregeln](01-ueberblick/dokumentationsregeln.md) | Entwicklung |
| | [Wiki benutzen: Lesen, Bearbeiten, Vorschlagen](01-ueberblick/wiki-benutzen.md) | alle |
| **2 Architektur** | [Systemüberblick](02-architektur/systemueberblick.md) | Entwicklung |
| | [Datenbank, Rollen und Zugriffsrechte](02-architektur/datenbank.md) | Entwicklung |
| | [Anmeldung und Sicherheit](02-architektur/anmeldung-und-sicherheit.md) | Entwicklung |
| **3 Entwicklung** | [Entwicklungsumgebung einrichten](03-entwicklung/einrichtung.md) | Entwicklung |
| | [Fehlerbehebung – bekannte Probleme](03-entwicklung/fehlerbehebung.md) | Entwicklung |
| **4 Betrieb** | [Konten und Dienste](04-betrieb/konten-und-dienste.md) | Admin |
| | [E-Mail-Versand (Supabase + Brevo)](04-betrieb/e-mail-versand.md) | Admin |
| **5 Admin** | [Benutzer verwalten](05-admin/benutzer-verwalten.md) | Admin |
| | [Authenticator zurücksetzen](05-admin/authenticator-zuruecksetzen.md) | Admin |
| **6 Entscheidungen** | [Entscheidungslog](06-entscheidungen/entscheidungslog.md) | alle |
| | [Offene Punkte](06-entscheidungen/offene-punkte.md) | alle |
| **Vorlagen** | [Seitenvorlage](vorlagen/seitenvorlage.md) | Entwicklung |

Änderungen am Code stehen im [CHANGELOG](../CHANGELOG.md).

## In der App lesen
Diese Seiten sind auch **in der App** unter **Wiki** zu finden – mit Seitenbaum, gezeichneten Diagrammen
und Zugriffsrechten (Admin-Seiten sehen nur Admins).

## Hinweis zum Format
Jede Seite beginnt mit einem Kopfbereich (`titel`, `bereich`, `zugriff`, `stand`, `autor`).
Diese Angaben übernimmt die Dokumentationsplattform (WICH-1.2) beim Import –
`zugriff` legt fest, wer die Seite später sehen darf.
Diagramme sind im Format **Mermaid** geschrieben; GitHub und später die Plattform zeigen sie als Grafik an.
