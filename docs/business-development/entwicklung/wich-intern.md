---
titel: "Wich Intern – Technische Dokumentation"
pfad: "/wiki/business-development/entwicklung/wich-intern"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-18"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-18"
version: 1
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Wich Intern – Technische Dokumentation
Willkommen! Hier steht alles zur internen Plattform der Wich Immobilien GmbH:
was sie kann, wie sie gebaut ist, wie man sie betreibt und warum sie so gebaut ist.

> **Neu im Projekt?** Lies zuerst [Projekt und Ziele](../../ueberblick/projekt-und-ziele.md),
> dann [Arbeitsweise](../../ueberblick/arbeitsweise.md) und richte dir danach die
> [Entwicklungsumgebung](../../entwicklung/einrichtung.md) ein.

## Seitenbaum

| Bereich | Seite | Für wen |
|---|---|---|
| **1 Überblick** | [Projekt und Ziele](../../ueberblick/projekt-und-ziele.md) | alle |
| | [Arbeitsweise: Tickets, Updates, Git](../../ueberblick/arbeitsweise.md) | Entwicklung |
| | [Dokumentationsregeln](../../ueberblick/dokumentationsregeln.md) | Entwicklung |
| | [Wiki benutzen: Lesen, Bearbeiten, Vorschlagen](../../ueberblick/wiki-benutzen.md) | alle |
| **2 Architektur** | [Systemüberblick](../../architektur/systemueberblick.md) | Entwicklung |
| | [Datenbank, Rollen und Zugriffsrechte](../../architektur/datenbank.md) | Entwicklung |
| | [Anmeldung und Sicherheit](../../architektur/anmeldung-und-sicherheit.md) | Entwicklung |
| **3 Entwicklung** | [Entwicklungsumgebung einrichten](../../entwicklung/einrichtung.md) | Entwicklung |
| | [Fehlerbehebung – bekannte Probleme](../../entwicklung/fehlerbehebung.md) | Entwicklung |
| **4 Betrieb** | [Konten und Dienste](../../betrieb/konten-und-dienste.md) | Admin |
| | [E-Mail-Versand (Supabase + Brevo)](../../betrieb/e-mail-versand.md) | Admin |
| **5 Admin** | [Benutzer verwalten](../../admin/benutzer-verwalten.md) | Admin |
| | [Authenticator zurücksetzen](../../admin/authenticator-zuruecksetzen.md) | Admin |
| **6 Entscheidungen** | [Entscheidungslog](../../entscheidungen/entscheidungslog.md) | alle |
| | [Offene Punkte](../../entscheidungen/offene-punkte.md) | alle |
| **Vorlagen** | [Seitenvorlage](../../vorlagen/seitenvorlage.md) | Entwicklung |

Änderungen am Code stehen im CHANGELOG (im Repository).

## In der App lesen
Diese Seiten sind auch **in der App** unter **Wiki** zu finden – mit Seitenbaum, gezeichneten Diagrammen
und Zugriffsrechten (Admin-Seiten sehen nur Admins).

## Hinweis zum Format
Jede Seite beginnt mit einem Kopfbereich (`titel`, `bereich`, `zugriff`, `stand`, `autor`).
Diese Angaben übernimmt die Dokumentationsplattform (WICH-1.2) beim Import –
`zugriff` legt fest, wer die Seite später sehen darf.
Diagramme sind im Format **Mermaid** geschrieben; GitHub und später die Plattform zeigen sie als Grafik an.

