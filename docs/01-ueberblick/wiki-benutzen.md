---
titel: "Wiki benutzen: Lesen, Bearbeiten, Vorschlagen"
bereich: 1 Überblick
zugriff: alle
stand: 18.11.2026
autor: Caleb James
---

# Wiki benutzen: Lesen, Bearbeiten, Vorschlagen

**Worum geht es?** So findest du Wissen im Wiki, schlägst neue Seiten vor und änderst bestehende.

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
