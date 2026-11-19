---
titel: "Wiki benutzen: Lesen, Bearbeiten, Vorschlagen"
pfad: "/wiki/ueberblick/wiki-benutzen"
sichtbar_fuer: "everyone"
bearbeiter_rollen: ""
erstellt_von: "System / Doku-Update"
erstellt_am: "2026-11-18"
zuletzt_geaendert_von: "System / Doku-Update"
zuletzt_geaendert_am: "2026-11-19"
version: 9
exportiert_am: "2026-11-19"
---

> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.

# Wiki benutzen: Lesen, Bearbeiten, Vorschlagen
**Worum geht es?** So findest du Wissen im Wiki, schlägst neue Seiten vor und änderst bestehende.

## Kurz und knapp
- **Lesen:** oben auf **Wiki** klicken, links im Seitenbaum navigieren. Mit **▶** klappst du Bereiche auf und zu.
- **Suchen:** Suchfeld 🔍 über dem Seitenbaum – findet Titel und Text, auch Wortanfänge („prov“ → „Provision“).
- **🔔 oben rechts:** Benachrichtigungen zu deinen Vorschlägen (rote Zahl = neu).
- **KI-Chat** (Knopf 💬 unten rechts): Fragen stellen, Antwort aus dem Wiki mit Quellen – siehe [KI-Chat](../architektur/ki-chat.md).
- **Neue Seite:** auf einer Seite **„Unterseite vorschlagen“** – nach Freigabe durch einen Admin ist sie für alle sichtbar.
- **Ändern:** **„Änderung vorschlagen“** erscheint nur bei Seiten, die du bearbeiten darfst. Die alte Version bleibt online, bis ein Admin freigibt.
- **🔒 Vertraulich:** Bereiche mit Schloss sehen nur namentlich eingetragene Personen – auch Admins nicht.

## Wer darf was?
| | Lesen | Bestehende Seite ändern | Neue Seite anlegen |
|---|---|---|---|
| **Admin** | alles | direkt, sofort online | direkt, sofort online |
| **Alle anderen** | Seiten, die für dich freigegeben sind | eigene Seiten und Seiten deines Bereichs – **mit Freigabe** | unter jeder Seite, die du lesen kannst – **mit Freigabe** |
| **Eingetragen in 🔒 vertraulichem Bereich** | diesen Bereich | direkt, sofort online | direkt, sofort online |
| **Admin, nicht eingetragen** | 🔒 Bereich **nicht** sichtbar | – | – |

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

## Bilder, PDFs und Zeichnungen
Im Editor über den Textfeld-Reitern:
- **📎 Bild oder PDF hochladen** – Bilder erscheinen auf der Seite, PDFs als Link „📄 Dateiname“.
  Im Editor geht es auch mit **„/“ → Bild**, per **Ziehen und Ablegen** oder **Einfügen (Strg+V)** eines Screenshots.
- **✏️ Neue Zeichnung** – öffnet eine Zeichenfläche (Excalidraw): Kästen, Pfeile, Text, freies Zeichnen.
  **„Zeichnung übernehmen“** fügt sie als Bild in die Seite ein.
- **Zeichnung bearbeiten** – für jede Zeichnung der Seite gibt es einen Knopf mit Vorschaubild; danach ersetzt die neue Fassung die alte.

Regeln:
- Erlaubt: **PNG, JPG, WebP, GIF, PDF**, höchstens **10 MB** pro Datei.
- Eine Datei hat **denselben Zugriff wie ihre Seite** – in 🔒 Bereichen sehen sie nur die eingetragenen Personen.
  (Bei einem Vorschlag für eine **neue** Seite gilt der Zugriff der Seite darüber.)
- Dateien werden **nie gelöscht oder überschrieben**: Ältere Versionen einer Seite zeigen weiter ihre Bilder.
- **Vorher prüfen:** keine Passwörter, Schlüssel oder fremden Kundendaten auf Screenshots.
- Klick auf ein Bild öffnet es in voller Größe.

## Suche
- Suchfeld über dem Seitenbaum, Enter drücken. Treffer zeigen Titel, Adresse und Textausschnitt mit markierten Wörtern.
- Mehrere Wörter = alle müssen vorkommen. Groß-/Kleinschreibung egal; deutsche Wortformen werden erkannt.
- Du findest **nur Seiten, die du sehen darfst** – 🔒 Bereiche nur, wenn du eingetragen bist.

## Seiten verschieben und ordnen
- **Am Computer (Admins):** unter dem Seitenbaum **„⇅ Seiten ordnen“** → Seite ziehen:
  an den **oberen Rand** einer Seite = davor, **unteren Rand** = dahinter, **Mitte** = als Unterseite.
  „Hierher ziehen: oberste Ebene“ für ganz oben. **„Fertig“** beendet den Modus.
- **Auf jedem Gerät:** auf der Seite **„Verschieben“** → neuen Platz wählen → am Anfang oder am Ende.
- Unterseiten ziehen mit um. Zugriff und Inhalt bleiben gleich.
- **Alte Links funktionieren weiter:** die alte Adresse leitet automatisch zur neuen.
- In 🔒 Bereiche hinein oder heraus kann nicht verschoben werden. Innerhalb eines 🔒 Bereichs dürfen die eingetragenen Personen verschieben (über „Verschieben“).

## Benachrichtigungen 🔔
| Ereignis | Wer wird benachrichtigt |
|---|---|
| Neuer Vorschlag | alle Admins (außer der Person selbst) |
| Vorschlag freigegeben / abgelehnt (mit Kommentar) | die Person, die vorgeschlagen hat |
| Doku-Update mit Konflikt | alle Admins (nur in Wich Immobilien Intern) |

In Wich Immobilien Intern unter 🔔 oben rechts; zusätzlich **per E-Mail** (von `it@wich-immobilien.de`), sobald der E-Mail-Versand eingerichtet ist.
Beim Öffnen der Liste werden alle als gelesen markiert.

## Meine Vorschläge
Links unten im Wiki: **„Meine Vorschläge“** zeigt den Status:
**Wartet auf Freigabe** · **Freigegeben** · **Abgelehnt** (mit Kommentar) · **Zurückgezogen**.
Offene Vorschläge kannst du **weiter bearbeiten** oder **zurückziehen**.

## Wer hat die Seite erstellt und geändert?
Oben auf jeder Seite: **„Erstellt von … am …“** und **„Zuletzt geändert von … am …“**.
Bei freigegebenen Vorschlägen steht dort die Person, die den Vorschlag geschrieben hat – nicht der Admin.

## Versionen und Änderungsprotokoll
- **„Versionen“** (auf jeder Seite): alle Versionen dieser Seite mit Autor:in, Datum und Notiz
  (Erstellt · Bearbeitet · Vorschlag freigegeben · Wiederhergestellt · Doku-Update).
  **„Änderungen“** zeigt rot/grün, was sich gegenüber der Version davor geändert hat; **„Inhalt“** zeigt den Text.
- **„Änderungsprotokoll“** (links unten im Wiki): alle Änderungen im ganzen Wiki, neueste oben.
- **Rückgängig machen (Admins):** bei der neuesten Version **„Diese Änderung rückgängig machen“**,
  bei älteren Versionen **„Diese Version wiederherstellen“**. Dabei entsteht eine neue Version – nichts geht verloren.

## Zugriff einstellen
Auf jeder Seite (**nur Admins**; in 🔒 Bereichen nur Admins, die eingetragen sind): Knopf **„Zugriff“**.
Wer eine Seite sehen und bearbeiten darf, darf deshalb noch **keinen Zugriff vergeben**. Überblick über alles: Admin-Dashboard → *Wer sieht was*.
- **Sichtbar für Rollen** – z. B. „Alle“ oder nur „Verkauf“ und „Geschäftsführung“.
- **Sichtbar für einzelne Personen** – zusätzlich zu den Rollen.
- **Bereich bearbeiten (Änderungen vorschlagen)** – diese Rollen dürfen die Seite und alle Unterseiten bearbeiten (mit Freigabe).
- **Auch für alle Unterseiten übernehmen** – überschreibt den Zugriff aller Unterseiten (🔒 Unterbereiche bleiben unberührt).
- Neue Unterseiten übernehmen automatisch den Zugriff der Seite darüber.

## Vertrauliche Bereiche 🔒
Für Inhalte wie Gehälter oder Bewerbungen. **Vertraulich stellen** (unten auf der Zugriffs-Seite, nur Admins):
1. Personen auswählen, die den Bereich sehen dürfen (mindestens eine).
2. Bestätigen: „Admins sehen diesen Bereich danach nicht mehr“ – **auch du nicht**, wenn du dich nicht auswählst.

Danach gilt für die Seite **und alle Unterseiten**:
- Nur die eingetragenen Personen sehen sie – im Seitenbaum, in Versionen, im Änderungsprotokoll.
- Eingetragene Personen ändern **direkt** (ohne Freigabe), legen Unterseiten an und stellen Versionen wieder her.
- Die **Personenliste ändern** und die Vertraulichkeit **aufheben** können nur **Admins, die eingetragen sind**. Danach sehen alle Admins den Bereich wieder.
- Vertrauliche Bereiche werden **nicht** nach Git exportiert und von Doku-Updates nie verändert.

> **Grenze:** Der Schutz gilt in Wich Immobilien Intern. Wer direkten Zugang zur Datenbank hat (Supabase-Projekt, Secret Key, Datenbank-Passwort), kann technisch alles lesen. Siehe „Offene Punkte“.

## Für Admins
- **Wiki → Freigaben** (rote Zahl = offene Vorschläge): links aktuelle Version, rechts Vorschlag → **Freigeben** oder **Ablehnen** mit Kommentar.
- Warnung „Seite wurde geändert, nachdem der Vorschlag begonnen wurde“: Beim Freigeben würde die neuere Version überschrieben – vorher abgleichen.
- **⚠ Konflikt · Doku-Update (Entwicklung):** Ein Doku-Update aus der Entwicklung traf auf eine Seite, die im Wiki geändert wurde. Nichts wurde überschrieben – vergleichen, dann **Freigeben** (Doku-Update übernehmen) oder **Ablehnen** (Wiki-Version behalten).
- **Sichtbarkeit und Bereichs-Bearbeiter** festlegen: Knopf **„Zugriff“** auf der Seite (siehe oben).

