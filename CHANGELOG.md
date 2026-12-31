# Changelog

## Aufgaben: „Freigeben“, „Freigeben, mit Zusatz“, „Nicht freigeben“ mit Stelle im Bild (31.12.2026, Branch `dev`, WICH-26.2 Teil B, Baustein 6)
- Baupaket: 2-regeln.md F2 bis F5, Bildschirme 2-16 bis 2-20; Texte wie in der Vorführung („Freigegeben, mit Zusatz.“, „Geht zurück an IT & KI.“).
- Migration `0127_aufgaben_freigeben.sql`: Spalten `return_text`, `return_mark`; `task_release()` (F2 erledigt + Info an IT & KI; F3 der Zusatz wird eine neue Aufgabe „Wartet auf Tag“ im selben Ticket, außer er ist nur ein Dank), `task_return()` (F4 Grund nötig, Stelle in einem Bild auf Wunsch, Status „Wartet auf Tag“; pünktlich fertig gemeldet → erster Tag geleert, sonst bleibt er). Verlauf `freigegeben` / `zurueckgegeben` mit Grund. Meldungen `frage_freigegeben`, `frage_nicht_frei`.
- Bei mir: Geschäftsführung bei „… ist fertig“ mit „Freigeben“, „Freigeben, mit Zusatz“ („Freigeben, und was noch?“), „Nicht freigeben“ („Was passt nicht?“, Stelle in einem Bild antippen). IT & KI sieht „Noch nicht freigegeben.“, „Fehlt noch“, „Wo“, das Bild mit der Stelle und nennt den Tag neu.
- „Fertig melden“: Zeichen „Aufgabe“ oben wieder in Farbe.

## Aufgaben: „Fertig melden“ mit Bildern, Video, Testsystem oder ohne Bild (31.12.2026, Branch `dev`, WICH-26.2 Teil B, Baustein 5)
- Baupaket: 2-regeln.md F1, F5, Bildschirme 2-15 (IT fertig melden), 2-17 bis 2-19 (was die Geschäftsführung sieht). Auftrag Schritt 2: größte Videodatei → **200 MB** (Caleb 31.12., Supabase Pro).
- Migration `0126_aufgaben_fertig_melden.sql`: privater Bucket `aufgaben-nachweis` (200 MB, Bilder + Videos), Spalten `done_text`, `show_kind`, `show_where`, `show_files`, `done_at`; `task_can_report()`, `task_done()` (Satz nötig, Bilder 1–8, Video genau 1, Testsystem mit „Wo“; Status „Zur Freigabe“, Runde +1, Fertig-Datum F5, Verlauf `fertig`). Meldung `frage_fertig` an die Geschäftsführung: „… ist fertig“ mit dem Satz.
- Hochladen vom Browser direkt in den Speicher (signierte Upload-Adresse, `proofUploadUrl`), nie über unseren Server. Ansehen über `/bei-mir/nachweis/…`: nur die beiden Seiten der Aufgabe (RLS), dann eine kurzlebige signierte Adresse – Videos spielen so auch auf dem iPhone.
- Bei mir: „Fertig melden“ bei laufenden und überfälligen Aufgaben (auch aus „Als Nächstes zugesagt“, Niclas 26.12.), Seite „Was ist neu?“ (bei kaputt: „Woran lag es?“) und „Wie zeigst du es?“. Die Geschäftsführung sieht „… ist fertig“, den Satz, Video oder Bilder und „Wo“. Die Knöpfe zum Freigeben kommen mit Baustein 6.
- Einmal in Supabase (dev und prod): Storage → Settings → „Upload file size limit“ mindestens 200 MB.

## Aufgaben: „Wichtig“, „Früher nötig“, neu planen (31.12.2026, Branch `dev`, WICH-26.2 Teil B, Baustein 4)
- Baupaket: 2-regeln.md T10 bis T14, Bildschirme 2-14, 2-21, 2-22; Texte wie in der Vorführung (2-logik.js `planen`, 4-bedienen.js).
- Migration `0125_aufgaben_wichtig_frueher.sql`: Spalten `earlier_text`, `plan`; `plus_working_days()`, `task_make_plan()` (T11: in fünf Arbeitstagen, nie später, sonst morgen; die nächste zugesagte Aufgabe dazwischen rückt drei Arbeitstage nach hinten), `task_important()` (T10, läuft sie noch nicht: nur markiert), `task_earlier()` (T13, nur mit Grund), `task_plan_apply()` (T12 „So machen“ / „Tage ändern“: Info je geänderte Aufgabe, bei der verschobenen zählt der neue Tag als erster Tag, Verlauf `neuer_tag` mit Grund), `task_not_earlier()` (T14, nur mit Grund, alter Tag bleibt, Info). Meldung `frage_wichtig` an IT & KI („Jetzt wichtig: …“ / „Früher nötig: …“).
- Bei mir: Geschäftsführung bei ihrer laufenden Aufgabe „Fertig: …“, „Wichtig: Ja, von dir markiert“, Knöpfe „Wichtig“ / „Nicht mehr wichtig“ und „Früher nötig“ (Feld „Bis wann brauchst du es, und warum?“). IT & KI: „Jetzt wichtig.“ / „Wird früher gebraucht.“ mit „Neuer Tag“ und „Dafür später“, Knöpfe „So machen“, „Tage ändern“ (ein Tag je Zeile, „Tage zusagen“), „Geht nicht früher“ (Feld „Warum geht es nicht früher?“). „Wichtig: Ja“ bei laufenden Aufgaben.
- Unteraufgaben in der Aufgabe jetzt nach Nummer sortiert (WICH-4.1, 4.2, …).

## Sperre am Ticket, erster Tag im Verlauf, Ticketnummer und Unteraufgaben in der Aufgabe (31.12.2026, Branch `dev`, WICH-26.2)
- Niclas 26.12.: Tag und Status einer Aufgabe nur über die Aufgabe. Migration `0124_ticket_sperre_erster_tag.sql`: Trigger `it_tickets_task_lock` – hat ein Ticket eine offene Aufgabe, lehnt die Datenbank Änderungen an Status, Tag und Prüfer direkt am Ticket, auf dem Board und über Lena ab („planned by task“). Was die Aufgabe selbst ändert (task_sync_ticket) und Regeln im Hintergrund laufen weiter. Tickets ohne Aufgabe (eigene IT-Tickets) ändern sich wie bisher.
- Ticket-Seite: bei einer Aufgabe Status, Prüfer und Tag nur zum Lesen, dazu „Tag, Status und Prüfer dieser Aufgabe werden über „Bei mir“ geplant.“ mit Link; kein Prüfkasten und kein „Zur Prüfung“ am Ticket (Freigabe kommt über Bei mir, Baustein 6). Fehlertext `plannedByTask`.
- Niclas 26.12. (Verlauf): `task_takeover()` schreibt bei „in Arbeit“ den ersten Tag (`tag_zugesagt`) in den Verlauf und setzt `check_state` wie 0123; schon übernommene Aufgaben bekommen den Eintrag nachträglich.
- Bei mir (Caleb 31.12.): eine Aufgabe zeigt ihre Ticketnummer als Link und die Unteraufgaben des Tickets mit Nummer und Status, nur zum Lesen – Brücke bis zu den Projekten in Schritt 3.

## Aufgaben: „Klappt es morgen?“, neuer Tag mit Grund, überfällig (24.12.2026, Branch `dev`, WICH-26.2 Teil B, Baustein 3)
- Baupaket: 2-regeln.md T5 bis T8, 3-knoepfe.md (`klapptja`, `s:tagneu`), Bildschirme 2-11, 2-12, 2-13, 2-23; Texte wie in der Vorführung (3-seiten.js, 4-bedienen.js).
- Migration `0123_aufgaben_klappt_neuer_tag.sql`: Spalten `check_state` (gefragt, ja, entfaellt) und `reply_by`; `task_klappt()` (T6), `task_new_day()` (T7, nur mit Grund, `first_due` bleibt, Info an die Geschäftsführung „… jetzt bis …“, „Vorher war es der …“, Grund), `task_tick()` (T8 überfällig am nächsten Arbeitstag um 8 Uhr, Antwort bis 12 Uhr, Verlauf `verstrichen`, Info an die Geschäftsführung; T5 „Klappt es morgen?“ am Arbeitstag davor um 9 Uhr; bei Eiligem eine Stunde vorher bzw. sofort). `task_commit()` merkt sich, wenn die Fragezeit schon vorbei ist. Meldungen `frage_klappt`, `frage_ueberfaellig`.
- `/api/cron`: ruft `task_tick` im 5-Minuten-Lauf auf.
- Bei mir (IT & KI): „Klappt es morgen?“ mit „Ja, klappt“ / „Nein, neuer Tag“; in Arbeit „Zugesagt bis …“ mit „Neuer Tag“ und „Rückfrage“; überfällig „Der Tag ist vorbei. Antwort bis 12 Uhr.“ mit „Neuer Tag“. Kalender für den neuen Tag mit „Was ist der Grund?“ und „Jetzt bis …“ (`TagWahl`, `?tagneu=`). Die Geschäftsführung sieht „Fertig: bis …“ bzw. „Verspätet sich, neuer Tag kommt“.
- Noch nicht: „Fertig melden“ (Baustein 5), „Wichtig“/„Früher nötig“ (Baustein 4), T9 (länger als zwei Wochen → Projekt).

## „Rückgängig“ statt „Gesendetes ändern“, Rückfrage ohne Olivia (24.12.2026, Branch `dev`, WICH-26.1)
- Niclas 24.12.: Nein zu „Gesendetes ändern“ (Regel Z7). `/bei-mir/gesendet`, `EditSent.tsx`, `editSent` und die Funktionen `question_edit_sent` / `question_editable` (0113) sind entfernt.
- Migration `0122_zurueckholen_statt_aendern.sql`: `question_withdraw()` – der Absender holt Gesendetes zurück, solange die andere Seite nichts getan hat (keine Antwort, keine Rückfrage, nicht gesehen, kein Tag). Frage/Info/Bitte/Aufgabe, ihr Verlauf, ein noch nicht gesendeter Handy-Hinweis und ein gemeldeter Kauf fallen weg; ein nur für die Aufgabe angelegtes Ticket wird gelöscht markiert. War der Hinweis schon auf dem Handy, kommt „Zurückgeholt.“ hinterher. Am vorhandenen Ticket bleibt „zurückgeholt“ im Verlauf.
- Nach dem Senden: „Gesendet.“ mit „Rückgängig“ (wie 1-10). Danach öffnet „+ Neu“ wieder mit Text und Bild (nur im Browser-Tab gespeichert, nie in der Adresse).
- Rückfrage von IT & KI (Regel A4): Die Frage geht so raus, wie sie im Feld steht. `shapeFollowup` ist entfernt – Olivia arbeitet nur bei „+ Neu“ (olivia.md).
- Wiki: `doku-updates/2026-12-24b.json` (Neu in Wich Intern, 24.12.).

## Übernommene Aufgaben gehen an IT & KI (24.12.2026, Branch `dev`, WICH-26.2)
- Migration `0121_aufgaben_an_it.sql`: Im Testsystem war bei einigen Tickets die Geschäftsführung als zuständig eingetragen; `task_takeover()` hat sie als Empfänger der Aufgabe übernommen, „Wartet auf Tag“ lag dann bei ihr. Bereits übernommene Aufgaben werden richtiggestellt (an IT & KI), und `task_takeover()` nimmt nie die Geschäftsführung als Empfänger.
- `web/src/lib/questions/view.ts`: `withWhom()` kannte die Aufgabe nicht und hat sie immer der Geschäftsführung zugeordnet. Jetzt wie `question_with` in der Datenbank: Aufgabe liegt bei IT & KI, nur „Zur Freigabe“ bei der Geschäftsführung.
- „Zur Freigabe“ liegt richtig bei der Geschäftsführung; die Knöpfe „Freigeben“, „Freigeben, mit Zusatz“, „Nicht freigeben“ kommen mit Schritt 2 Teil B.

## Rückfrage auch nach der Antwort (24.12.2026, Branch `dev`, WICH-26.1)
- Migration `0120_rueckfrage_nach_antwort.sql`: `question_followup` erlaubt eine Rückfrage auch auf einer erledigten Frage (mit Antwort) und einer erledigten Info. Die Frage wird wieder „beantwortet“ (die Antwort bleibt), die Rückfrage liegt bei der anderen Seite; danach wie gewohnt. Info: wie A6 eine neue Frage „Es geht um …“.
- „Bei mir“: Bei erledigten Fragen und Infos steht „Rückfrage“ (bei der Geschäftsführung neben „Antwort ändern“).
- Grund (Caleb): Nach einem Ja kommt oft noch etwas zum selben Thema, z. B. ein bezahlter Dienst fällt weg. Ergänzung zum Baupaket – Vorschlag an die Geschäftsführung folgt (Grundsatz G).
- Lokal getestet: erledigte Frage mit „Ja“ → Rückfrage von IT & KI → „beantwortet“, liegt bei der Geschäftsführung, Antwort bleibt.

## Doku 24.12.2026 (Branch `dev`, WICH-26.1)
- `doku-updates/2026-12-24a.json`: Wiki-Seite „Neu in Wich Intern“, Abschnitt 24.12.2026 mit den 26.1-Punkten aus Niclas' Mails vom 23.12. (Olivia erfindet nichts, eine Frage je Rückfrage, Info ohne leere Angaben, keine Kästen über der Seite, Mehr Kontext bleibt Original). Schritt 2 kommt erst ins Wiki, wenn er live geht.

## Ticket-Übernahme für Schritt 2, Korrekturen der Geschäftsführung (23.12.2026, Branch `dev`, WICH-26.2, WICH-26.1)
- Migration `0119_aufgaben_uebernahme.sql`: Funktion `task_takeover()` (nur service_role / SQL-Editor). Stellt um, wenn sie aufgerufen wird – dev jetzt, prod am Tag, an dem Schritt 2 live geht. Nach Niclas' Antwort vom 23.12.: offene WICH-Tickets mit der Geschäftsführung als Prüfer werden Aufgaben; künftiger Tag → In Arbeit, vergangener oder kein Tag → Wartet auf Tag; Zur Prüfung → Zur Freigabe; offene BUG, die die Geschäftsführung gemeldet hat → Aufgabe „kaputt“. Alles andere bleibt im IT-Board, nichts wird gelöscht, nichts doppelt. Gibt die Zahlen vorher/nachher zurück.
- Korrektur: Der Originaltext unter „Mehr Kontext“ bleibt, wie er geschrieben wurde (Regel O4) – die Übersetzung von vorhin ist wieder raus.
- Korrektur: Bei der Rückfrage von IT & KI macht Olivia nur noch genau eine Frage daraus (Regel A4); die Antworten bleiben, wie getippt, kein eigener Vorschlag. Der Knopf „Rückfrage“ bei der Geschäftsführung bleibt. (Spalte `followup_suggestion` aus 0118 wird dafür nicht mehr gefüllt.)
- Lokal getestet: Prüfer-Ticket mit Termin 15.01. → In Arbeit, alter Termin → Wartet auf Tag, Prüfung → Zur Freigabe, BUG der GF → kaputt, eigenes Ticket bleibt; zweiter Aufruf übernimmt nichts.

## Abnahme 26.1: Punkte aus Niclas' Antwort vom 23.12. nachmittags (23.12.2026, Branch `dev`, WICH-26.1)
- Olivia erfindet nichts (Regel 1): Beträge und Angaben mit Zahlen, die nicht im Text stehen, und „Kündigung“ ohne ein Wort dazu kommen in „fehlt“ statt in die Angaben (`grounded`). Dienste wie OpenRouter, Supabase, Meta erklärt sie in einfachen Worten; nie „Die Geschäftsführung möchte …“; immer „du“. Was die andere Seite selbst liefert (Prüfergebnis, Freigabe), kommt nicht in „fehlt“.
- „Mehr Kontext“ geht auf Deutsch raus (`toGermanLong`). Bei einer Info fällt eine leer gelassene Angabe weg statt „Noch offen“.
- Rückfrage von IT & KI wie 1-09: Olivia macht daraus eine kurze Frage mit „du“, den Vorschlag als Angabe „Vorschlag“ und kurze Antwort-Knöpfe (`shapeFollowup`). Migration `0118_rueckfrage_vorschlag.sql`: Spalte `followup_suggestion`, `question_followup_suggest`, eine neue Rückfrage nimmt den alten Vorschlag weg. Bei der Geschäftsführung stehen „Etwas anderes“ und „Rückfrage“ unter den Antworten.
- Schritt 2 nur, wo eingeschaltet: `TICKETS_SCHRITT2=1` in der `.env` (dev). Ohne den Schalter kann die Geschäftsführung unter „+ Neu“ nichts senden, wie in Schritt 1. So kann 26.1 live gehen, ohne dass Schritt 2 mitgeht.
- Pop-ups: Meldungen aus „Bei mir“ (frage…) erscheinen nicht mehr als Kästen über der Seite – sie kommen aufs Handy und als Zahl im Menü, wie im Baupaket.
- Ursache „Die Geschäftsführung möchte …“ bei Calebs OpenRouter-Frage: Calebs Konto hatte auf prod noch die Rolle Geschäftsführung (entfernt 23.12.).

## Schritt 2, Teil A: Aufgaben geben und Tag zusagen (23.12.2026, Branch `dev`, WICH-26.2)
- Migration `0117_aufgaben_schritt2a.sql`: Art „aufgabe“ in `ticket_questions` mit den Status aus dem Baupaket (wartet_auf_tag, in_arbeit, zur_freigabe, neu_planen, ueberfaellig, erledigt) und den Feldern due_at, first_due (erster Tag), urgent_reason, broken, round, important. Jede Aufgabe bekommt ein normales WICH-Ticket (Prüfer = Geschäftsführung); das Ticket-Board folgt dem Stand (Trigger `task_sync_ticket`). `question_with` kennt Aufgaben (zur_freigabe → Geschäftsführung, sonst IT & KI). Neue Funktionen `task_create` (2-01 bis 2-03), `task_commit` (T1, T4: erster Tag, Info „… fertig bis …“ an die Geschäftsführung), `question_reply` (2-09, A7: Antwort auf eine Frage der Geschäftsführung geht als Info zurück), `de_day`. Meldung „Aufgabe: …“.
- „+ Neu“ der Geschäftsführung: Olivia (KI) macht eine Aufgabe oder eine Frage an IT & KI (Regel 5), mit „Fertig, wenn“, „Eilig, weil“, höchstens einer Frage mit Antworten zum Antippen (2-02, 2-03). Fehlendes steht als „Noch offen, klärt IT & KI“. Keine Ticket-Auswahl bei Aufgaben.
- „Bei mir“ von IT & KI: neue Aufgabe mit „Bis morgen“ (Vorschlag nach T2/T3), „Anderer Tag“, „Rückfrage“ (2-05). Tag wählen im Kalender, nur Arbeitstage (2-06), bei Eiligem die Stunde heute (2-07). Zugesagte Aufgaben stehen unter „Als Nächstes zugesagt“ (2-04, Z4). Frage der Geschäftsführung: „Antwort senden“ und „Rückfrage“ (2-09).
- `lib/questions/tage.ts`: Arbeitstage, Vorschlag T2/T3, „Bis morgen / Bis Freitag / Bis 8. Januar“.
- Lokal getestet (Datenbank): Aufgabe anlegen, liegt bei IT & KI, Tag zusagen, Ticket „In Arbeit“ mit Termin, Info an die Geschäftsführung, zweites Zusagen abgelehnt; Frage beantworten → erledigt + Info. Vorschläge: 23.12. 16:40 → Di 29.12. (Feiertage), kaputt → morgen, eilig 9:10 → heute 11 Uhr.
- Noch nicht in Teil A: „Klappt es morgen?“, neuer Tag mit Grund, überfällig, Wichtig/Früher nötig, Fertig melden, Freigeben. Wiki-Doku kommt mit dem Livegang von Schritt 2.

## Doku 23.12.2026 (Branch `dev`, WICH-26.1, WICH-7.5, WICH-7.9)
- `doku-updates/2026-12-23a.json`: Wiki-Seite „Neu in Wich Intern“ mit allem seit 21.12. (Olivia nur Deutsch, Überschriften, Rückfrage auf Rückfrage, Monatsgrenze, Bild groß, Akquise-Trichter aus der Schnittstelle, Antons Wochenlauf, Gesendetes ändern).
- Entscheidung Caleb 23.12.: Was die Akquise-App hat, kommt aus der Akquise-App. Aufträge wechseln von onOffice zur Akquise-App (kommt als eigener Umbau); alle Verkäufe zählen, nicht verknüpfte stehen getrennt. Leads bleiben bei VibeTrack, Werbung bei Meta.

## Akquise-Trichter aus der Lese-Schnittstelle, Bild groß ansehen (23.12.2026, Branch `dev`, WICH-7.5, WICH-26.1)
- `deploy/acquiza_import.py --schnittstelle`: liest Kontakte, Objekte, Termine, Verkäufe, Herkunft und Kampagnen-Quelle über die Lese-Schnittstelle der Akquise-App (gleicher Schlüssel wie die Akquise-Kopie) und füllt die Tabellen aus 0061 – mit denselben Regeln wie der Datei-Import: keine Namen, E-Mails, Telefonnummern, Adressen; E-Mail nur als Fingerabdruck, PLZ nur dreistellig, OFI fällt weg. Die Rohdaten liegen nur im Speicher. Vorher kam der Kasten „Von der Anfrage zum Verkauf“ einmal aus einer Exportdatei (03.12., nur dev); prod zeigte „Noch keine Akquise-Daten importiert“.
- Schutz: Kommen weniger als halb so viele Kontakte wie beim letzten Lauf, wird nichts ersetzt. Läufe älter als 7 Tage werden aus `acq_importe` gelöscht. `--datei` geht weiter.
- Neue crontab-Zeilen (alle 30 Minuten, 5 Minuten nach der Akquise-Kopie): dev 12,42 · prod 27,57, Log `acquiza-import.log`.
- „Bei mir“: Bild antippen → groß über der Seite; Antippen, X oder Escape schließt (`ZoomBild`).

## Monatsgrenze zählt nur „IT & KI allein“ (23.12.2026, Branch `dev`, WICH-26.1)
- Migration `0116_monatsgrenze_nur_allein.sql`: `purchases_month_total` zählt nur Käufe mit `decided = 'selbst'`, Monatliches in jedem Monat bis zur Kündigung – genau wie die Geld-Seite. Vorher zählten Käufe mit Ja der Geschäftsführung mit (Test-Maus 450 €), darum wurde „Adapter für 48 € gekauft“ zur Frage.
- Lokal getestet: Maus 450 € mit Ja + Kabel 44,50 € + Abo 3 €/Monat → 47,50 €.

## Olivia: Angaben immer auf Deutsch, Betrag nicht in der Frage-Überschrift (23.12.2026, Branch `dev`, WICH-26.1)
- `sendNew`: Was in die fehlenden Angaben getippt wird, geht immer durch `toGerman` (vorher nur am englischen Bildschirm). Olivia sah diese Texte nie, englische Angaben blieben englisch (1-07).
- `editSent` (Gesendetes ändern): Überschrift, Satz und Mehr Kontext ebenfalls durch `toGerman`.
- `polish()`: Bei einer Frage mit Kosten fällt der Betrag aus der Überschrift („Neue Maus kaufen?“), er steht unter „Kosten“.

## Abnahme 26.1: Punkte aus Niclas' Antwort vom 23.12. (23.12.2026, Branch `dev`, WICH-26.1)
- Olivia (KI): zweite feste Anweisung nach dem unveränderten Text der Geschäftsführung (`EXTRA_DE`): alles auf Deutsch, Fachwörter und Abkürzungen ersetzt (Fall 3), Frage-Überschrift mit „?“, Info zu einem Kauf mit Betrag in der Überschrift, die Frage selbst ist keine fehlende Angabe (1-09).
- `polish()` prüft das zusätzlich im Code: Frage endet mit „?“ (Betrag in Klammern am Ende fällt weg), Kauf-Info bekommt „, 48 €“ (1-12, 1-19).
- Leere Angabe heißt jetzt „Noch offen, klärt IT & KI“ (Regel O1).
- laptop-1: Liegt eine Rückfrage der Geschäftsführung bei IT & KI, stehen „Antwort senden“ und „Rückfrage“ nebeneinander. Migration `0115_rueckfrage_auf_rueckfrage.sql`: `question_followup` erlaubt eine Rückfrage auf die offene Rückfrage der anderen Seite.

## Antons Wochenlauf, Korrektur (21.12.2026, Branch `dev`, WICH-7.9)
- Migration `0114_anton_alte_bewertung_weg.sql`: Die alte Bewertung wird über `ki_route_move` abgeschlossen. 0112 nutzte ein direktes UPDATE, das `it_tickets_route_guard` sperrt („route status only via route“); der Fehler wurde verschluckt, AUF-7 blieb offen.
- `deploy/ki_team_dienst.py`: Klappt das Abschließen nicht, steht der Grund im Log.

## Gesendetes ändern (21.12.2026, Branch `dev`, WICH-26.1)
- IT kann eine gesendete Frage, Info oder Bitte ändern (Überschrift, ein Satz, Mehr Kontext) oder mit einem Ticket verknüpfen, solange die andere Seite noch nicht geantwortet hat. Link „Gesendetes ändern“ im geöffneten Eintrag, neue Seite `/bei-mir/gesendet`. Keine neue Meldung; die andere Seite sieht den neuesten Text. Verlauf: `gesendet_geaendert`, beim Verknüpfen `ticket_verknuepft`.
- Migration `0113_gesendetes_aendern.sql`: `question_editable`, `question_edit_sent` (prüft Absender, keine Antwort, keine Rückfrage, Status offen/ungelesen).
- Abweichung vom Baupaket (Grundsatz G): nur auf dev, live erst nach Ja der Geschäftsführung.

## Antons Wochenlauf hängt nicht mehr an einer alten Bewertung (21.12.2026, Branch `dev`, WICH-7.9)
- Migration `0112_anton_alte_bewertung.sql`: `anton_anzeigen_start` schließt eine offene Bewertung, die älter als 6 Tage ist, als „veraltet“ ab (Status Erledigt, Eintrag im Verlauf) und startet die neue Woche. Eine Bewertung aus dieser Woche bleibt die einzige offene. Grund: AUF-7 aus KW 49 wartete auf die Freigabe und blockierte jeden Montag („war schon offen“).
- Lokal getestet: alte Bewertung zu, neue angelegt; zweiter Aufruf in derselben Woche gibt die neue zurück.

## Kleine Animationen in Wich Intern (21.12.2026, Branch `dev`, WICH-29)
- Testseite unter Admin wieder entfernt; die Animationen sind jetzt an echten Stellen:
- Schalter mit Dehnung (`ToggleSwitch`): KI-Team › Steuerung, Team und jeder Assistent an/aus.
- Gedrückt halten zum Löschen (`HoldToConfirm`, 1,4 s, früher loslassen bricht ab): Ticket löschen, Kommentar löschen. Ersetzt den zweiten Bestätigungs-Knopf.
- Gleitende Reiter (`GlideTabs`, vorne zuerst, hinten zieht nach): Marketing, Admin, Aufgaben & Tickets.
- Platzhalter beim Laden schimmern statt zu blinken (`.mo-skel`): alle Seiten, Wiki.
- Knopf wird Fortschritt (`.mo-prog`): `SubmitButton` (Anmelden, Registrieren, Passwort und andere Formulare mit diesem Knopf).
- „Bei mir“ unverändert (Grundsatz G, nur nach Absprache mit Niclas). „Bewegung reduzieren“ im System schaltet alles ab.

## Hinweis-Fenster am Handy lesbar (21.12.2026, Branch `dev`, WICH-16)
- Am Handy stehen Zeichen und Text in der ersten Zeile über die ganze Breite, „Öffnen“, Ton und Schließen darunter. Vorher drückten die Knöpfe den Text auf ein Wort je Zeile zusammen.

## Meldung aufs Handy wie 1-03 (21.12.2026, Branch `dev`, WICH-26.1)
- Neue Frage, Bitte oder Info: Die Meldung zeigt nur noch die Überschrift (ohne „Frage:“ davor), darunter „2 neue“, wenn mehr als eins wartet. „Wich Intern · jetzt“ setzt das Handy selbst davor. Andere Meldungen (Antwort, Erinnerung, Rückfrage …) bleiben wie bisher.

## Bei mir: Leiste „Gesendet“ in „Der Reihe nach“ über den Knöpfen (21.12.2026, Branch `dev`, WICH-26.1)
- Nach einer Antwort in „Der Reihe nach“ steht „Gesendet.“ mit „Rückgängig“ direkt über den Antwort-Knöpfen. Seit die Knöpfe unten am Bildschirm kleben, lag die Leiste sonst darunter und war am Handy nicht zu sehen.

## Bei mir am Handy wie die Bildschirme 1-04 bis 1-24 (21.12.2026, Branch `dev`, WICH-26.1)
- Antworten untereinander wie 1-04: „Ja“ und „Ja, mit Zusatz“ in voller Breite, darunter „Nein“ und „Rückfrage“ nebeneinander. Am Laptop bleibt eine Reihe (laptop-2).
- Die Leiste unten nur bei Liste, Regeln und Geld (1-01, 1-10, 1-22 bis 1-24); bei einer geöffneten Frage, „Der Reihe nach“, „Antwort ändern“, Rückfrage und „Gilt das immer?“ nicht. Die Frage füllt den Bildschirm, die Knöpfe stehen unten.
- Leiste und Antwort-Knöpfe kleben am Handy unten am Bildschirm, auch wenn oben Hinweisleisten stehen (Testversion, „Ansicht als“).
- Beträge mit Cent immer mit zwei Stellen („18,50 €“), ganze Beträge ohne („4 €“).
- 1-18: kein roter Hinweis unter den Feldern; „Senden“ bleibt inaktiv, bis alles ausgefüllt ist.

## Bei mir auf Englisch: Texte der anderen Seite übersetzt (21.12.2026, Branch `dev`, WICH-26.1)
- Englische Oberfläche: Überschrift, Satz, Angaben (Name und Wert), „Mehr Kontext“, frühere Rückfragen und die Titel in der Liste übersetzt der Übersetzer des Browsers (keine KI). Gelber Hinweis: nur die deutsche Fassung ist verbindlich. Kann der Browser nicht übersetzen, bleibt Deutsch.
- `AutoTranslate` mit `className` (behält das Layout), `MoreToggle` lässt den zugeklappten Teil versteckt im Seiteninhalt, damit er mit übersetzt wird.

## Marketing: Zuordnen-Listen bleiben zu (21.12.2026, Branch `dev`, WICH-7.8)
- „Kampagnen den Landkreisen zuordnen“ und „Kampagnen zuordnen“ öffnen sich nicht mehr von selbst, wenn etwas offen ist. Offenes steht gelb mit Warnzeichen in der Überschrift.
- Aufgeklappt nur mit `zuordnen=lk` bzw. `zuordnen=kat` in der Adresse: nach Speichern/Übernehmen, aus „Heute“, aus Vorschlägen und aus der Meldung „neue Kampagne“.

## Landkreise der Kampagnen von dev nach prod (21.12.2026, Branch `dev`, WICH-7.8)
- `deploy/kreise_nach_prod.py` (neu, Python, nur Standardbibliothek): kopiert die Zuordnung Kampagne → Landkreise (`meta_kampagnen_kreis`) einmalig von wich-dev nach wich-prod. Ohne Schalter nur Anzeige; `--schreiben` legt fehlende Zeilen an, in prod abweichende bleiben (außer `--ueberschreiben`). wich-dev wird nur gelesen, Schlüssel werden nicht ausgegeben.

## Bei mir: Reihenfolge der Regeln wie 1-22 (21.12.2026, Branch `dev`, WICH-26.1)
- Regeln nach Zeit und dann nach Schlüssel sortiert: „Bis 50 € …“ steht immer vor „Was jeden Monat Geld kostet …“. Beide Startregeln haben dieselbe Zeit, deshalb kam die Reihenfolge vorher zufällig.
- Seite in „Bei mir“: die Rolle „management“ entscheidet, auch wenn die Person zusätzlich „admin“ hat. Vorher bekam Niclas mit beiden Rollen die IT-Seite (ohne „+ Neue Regel“, nur zwei Suchbeispiele). Olivia schreibt für diese Person als Geschäftsführung.

## Livegang 18.12.2026: Server-Doku (Betrieb)
- Doku `doku-updates/2026-12-18c.json`: „Server und Domain“ mit Tabelle „Geplante Läufe“ (prod und dev), Schlüssel in `.env` und `.env.production.local`, Migrationen 0001–0111, Vergleich von Schlüsseln und crontab vor jedem Pull Request, `tail -n`. Entscheidungslog: welche Läufe auf wich-prod laufen.

## Prüfliste: „Abbrechen“ im Editor (18.12.2026, Branch `dev`, WICH-28)
- Nach „Bearbeiten“ steht „Abbrechen“ sofort da, auch ohne Änderung. Vorher kam der Knopf erst nach einer Änderung. Bei einem Vorschlag von Olivia heißt er weiter „Verwerfen“.

## Prüfliste: prüfende Person darf ändern, Sperre bis zur nächsten Prüfung (18.12.2026, Branch `dev`, WICH-28)
- Migration `0111_checklist_lock.sql`: `it_tickets.checks_locked` (bei „erledigt“ gesetzt, bei „pruefung“ aufgehoben), `ticket_checks_save` auch für die prüfende Person, Sperre nach der Spalte statt nach dem Status.
- Ticket-Seite: Editor für Verantwortliche und prüfende Person, solange nicht gesperrt; Hinweis bei Sperre.

## Prüfliste: Quadrate, „Zurücksetzen“, Sprachwechsel ohne Neuladen (18.12.2026, Branch `dev`, WICH-28)
- ✓ und ✗ als breite Quadrate; markierter Punkt zeigt „Zurücksetzen“.
- `AutoTranslate` hängt an der Sprache: Wechsel EN → DE zeigt sofort wieder Deutsch (vorher erst nach Neuladen).

## Prüfliste: nur Zeichen, sofort auf Englisch (18.12.2026, Branch `dev`, WICH-28)
- ✓ (grün) und ✗ (rot) statt „Passt“/„Passt nicht“; nochmal tippen setzt zurück; Kommentar über die Sprechblase.
- Englische Oberfläche: `AutoTranslate` übersetzt Punkte, „Es erscheint“ und Kommentare gleich beim Öffnen mit dem Übersetzer des Browsers (keine KI). Kann der Browser nicht, bleibt Deutsch mit dem Knopf „Übersetzen“.

## Prüfliste entscheidet beim Abnehmen, Doku für die Live-Version (18.12.2026, Branch `dev`, WICH-28 / WICH-26.1)
- Migration `0110_checklist_review.sql`: Kommentar je Punkt (`note`), „Passt nicht“ nur mit Kommentar, Abnehmen aus „Zur Prüfung“ nur wenn alle Punkte „Passt“ (Trigger `it_tickets_checks_gate`), nach Erledigt keine Änderung der Liste (`it_ticket_checks_locked`). Zurück zur Prüfung: nur „Passt nicht“-Punkte wieder offen.
- Ticket-Seite: `CheckMark` je Punkt; „Abnehmen“ gesperrt bis alles „Passt“; „Zurückschicken“ nur bei „Passt nicht“, Grund mit Kommentaren. Editor schließt nach dem Speichern („Bearbeiten“).
- Doku `doku-updates/2026-12-18b.json`: neue Seite „Bei mir“, „Aufgaben und Tickets“ (Prüfliste), „Ticketsystem (technisch)“ (Bei mir, Prüfliste), Entscheidungslog, Neuigkeiten.

## Bei mir: Zahl im Menü und am App-Symbol, Bild mit Strg + V (18.12.2026, Branch `dev`, WICH-26.1)
- Niclas 18.12. (Ja): Zahl neben „Bei mir“ im linken Menü (`Sidebar` `counts`) und am App-Symbol (`AppBadge`, Badging API). Zählung `lib/questions/inbox-count.ts` nach derselben Regel wie die Liste (`withWhom`). Jede Handy-Meldung trägt die aktuelle Zahl (`badge`), `sw.js` setzt sie. In „Ansicht als“ zeigt das Symbol die eigene Zahl.
- Niclas 18.12.: keine Dateien, aber „Bild dazu“ auch mit Strg + V.
- Doku `doku-updates/2026-12-18a.json`.

## + Neu: Hinweis „Verbindlich ist nur die deutsche Fassung“, Feldantworten auf Deutsch, Fokus nach Fehler (18.12.2026, Branch `dev`, WICH-26.1)
- Gelber Hinweis auf der englischen Oberfläche (Eingabe und Prüfschritt): nur die deutsche Fassung ist verbindlich und wird gesendet; darunter der deutsche Text.
- Antworten in den Feldern werden bei englischer Oberfläche vor dem Senden ins Deutsche übersetzt (`toGerman`).
- Antwortformulare: nach „Schreib kurz etwas in das Feld.“ steht der Cursor wieder im Feld (vorher ging der erste Buchstabe verloren).

## + Neu: Übersetzung ohne Umspringen, deutscher Text sichtbar (18.12.2026, Branch `dev`, WICH-26.1)
- Englischer Prüfschritt zeigt erst nur „Olivia (AI) is translating …“, dann die fertige englische Fassung; „Send“ wartet so lange.
- Darunter „This goes out (in German):“ mit deutscher Überschrift und Kurztext. Eingabeseite (EN): „Your text is always sent in German.“

## + Neu: Olivia schreibt immer deutsch, Englisch nur zum Lesen (18.12.2026, Branch `dev`, WICH-26.1)
- Olivia bekommt keine Anweisung mehr für eine englische Fassung; der Entwurf ist immer deutsch und geht deutsch raus.
- Prüfschritt: Ist die Oberfläche englisch oder wird umgeschaltet, übersetzt `translateOlivia` den deutschen Entwurf zum Lesen. Hinweis „Geht auf Deutsch raus.“ Zurück auf Deutsch zeigt wieder das Deutsche.

## + Neu: Prüfschritt ganz auf Englisch (18.12.2026, Branch `dev`, WICH-26.1)
- `translateDraft` (olivia.ts): bei englischer Oberfläche wird der fertige Entwurf nach der Geldprüfung in einem zweiten kurzen Aufruf übersetzt (Überschrift, Kurztext, Angaben, Fragen der Felder). Vorher fehlte das „en“-Feld von Olivia oft, und bei Kosten blieben die Feldfragen deutsch. Gespeichert und gesendet wird weiter deutsch.

## Bei mir: Chat-Knopf auch geschlossen weg, Überschriften fett (17.12.2026, Branch `dev`, WICH-26.1)
- `ChatWidget`: auf /bei-mir auch der geschlossene Knopf „KI-Assistent“ weg (S1); die Prüfung stand vorher nur beim offenen Chat.
- `tickets.css`: Überschriften (h3) fett wie in der Vorlage.

## Bei mir: Suchen (17.12.2026, Branch `dev`, WICH-26)
- Bildschirme 4-11 bis 4-14 aus Schritt 4 vorgezogen: Reiter „Suchen“ (Laptop), Knopf „Suchen“ in „Bei mir“ (Handy). `lib/questions/search.ts` nach `finde()`/`satz()` der Vorführung: Wörter gegen Fragen, Tickets und Regeln, Antwortsatz aus den Daten, nichts an die KI. Beispiele, „Zuletzt beantwortet“, „Dazu finde ich nichts. Ich rate nicht.“, mehrere Treffer.
- Link „Erledigt (letzte 14 Tage)“ entfernt (galt bis zur Suche).
- Doku `doku-updates/2026-12-17e.json`.

## Bei mir: Abgleich mit den Bildschirmen 1-01 bis 1-24 (17.12.2026, Branch `dev`, WICH-26.1)
- Meldung unten (`.meld`) nach jeder Aktion mit den Wörtern der Vorführung; Parameter `m` statt `gesendet`/`zurueck`. „Rückgängig“ nur, wo die Datenbank es kann (Antworten, Rückfragen).
- „Antwort ändern“ meldet „Geändert auf Nein/Ja.“ (`wechsel`).
- „Der Reihe nach“, Schluss: Zahlwörter wie die Vorführung („Zwei Sachen erledigt.“).
- E-Mail-Adressen mit `class="fest"` in Angaben, Antworten, Regeln.
- 1-19: kleiner Kauf ohne Angaben im Prüfschritt.
- Handy: Seite „Regeln & Geld“ (`?tab=mehr`), Regeln und Geld mit „‹ Zurück“.
- Doku `doku-updates/2026-12-17d.json`.

## + Neu: Mit Ticket verknüpfen (17.12.2026, Branch `dev`, WICH-26.1)
- Im Prüfschritt (1-18) Knopf „Mit Ticket verknüpfen“, öffnet `TicketPicker` (zurückgeholt, ohne „Ohne Ticket“). Gewähltes Ticket → Zeile „Es geht um …“. Abweichung vom Baupaket, gilt bis Schritt 2.
- Doku `doku-updates/2026-12-17c.json`.

## Bei mir: Erledigt (letzte 14 Tage) (17.12.2026, Branch `dev`, WICH-26.1)
- Niclas E-Mail 8, Nr. 3: Link „Erledigt (letzte 14 Tage)“ unter der Liste, Ansicht `/bei-mir?erledigt=1`. Fällt weg, sobald „Suchen“ in Schritt 4 läuft.
- Ebenfalls von Niclas bestätigt (Nr. 1, 2): Kasten „Fragen zu diesem Ticket“ bis Schritt 2; Meldungen-Kasten nur solange aus, ohne Ausschalten.
- Doku `doku-updates/2026-12-17b.json`.

## Bei mir genau nach Baupaket, Schritt 1 (17.12.2026, Branch `dev`, WICH-26.1)
- Migration `0109_baupaket_schritt1.sql`: Arten frage/info/bitte, Status offen/beantwortet/erledigt/rueckgaengig_machen/ungelesen, Rückfrage als Felder (`followup_by`, `followup_choices`, `followup_last`), Bilder (`images`). Alte Einträge werden umgestellt (rueckfrage → offen mit Rückfrage, rueckgaengig → rueckgaengig_machen, Info offen → ungelesen, regel → frage). Neue Funktionen `question_bitte_done`, `question_rule_from_answer`, `ticket_rule_add`; Grenzen kommen aus der Regel „grenzen“.
- `app/bei-mir/page.tsx` neu nach 1-01 bis 1-24 (Liste, Der Reihe nach, Antwort ändern, Soll das immer gelten, Regeln, Geld). Logik in `lib/questions/view.ts` (wie `sicht()` der Vorführung), Knöpfe in `DetailActions.tsx`.
- `+ Neu` nach 1-17 bis 1-19: Olivia (KI) wählt die Art, `applyMoney` entscheidet Info oder Frage, Kostenangaben Pflicht, Bild dazu (Route `bei-mir/bild`).
- Entfernt: QuestionCard, AnswerBox, SeenBox, AskForm, TicketPicker, LinkTicket, Aktionen `askQuestion`, `reportPurchase`, `setLimits`, `addNote`, `linkTicket`. Kein Meldungs-Kasten und kein Chat-Knopf auf /bei-mir.
- Doku `doku-updates/2026-12-17a.json`.

## Prüfliste: Übersetzen, prüfende Person mit Olivia, kein Raten bei leeren Tickets (16.12.2026, Branch `dev`, WICH-28)
- Migration `0108_review_checklist_reviewer.sql`: `ticket_checks_save` erlaubt der prüfenden Person das erste Anlegen (nur solange keine Liste da ist).
- `checksDraft`: auch für die prüfende Person; Fehler `empty`, wenn das Ticket kaum Inhalt hat. Editor: mehrzeilige Felder, Modus „nur Olivia“, `TextActions` (Übersetzen im Browser) auf Englisch; `lib/tickets/checkText.ts`.
- Doku `doku-updates/2026-12-16p.json`.

## Prüfliste an jedem Ticket (16.12.2026, Branch `dev`, WICH-28)
- Migration `0107_review_checklist.sql`: Tabelle `it_ticket_checks` (tun, wo, erscheint, Ergebnis), `ticket_checks_save` (Recht „manage“, ersetzt die Liste = neue Runde), `ticket_check_set` (Recht „review“). Hilfe, keine Sperre fürs Abnehmen.
- `lib/tickets/checks.ts` (Speichern, Ankreuzen, Vorschlag von Olivia ohne Kommentare, nicht bei vertraulichen Tickets), `components/tickets/Checklist.tsx` + `ChecklistEditor.tsx`, Ticket-Seite: Kasten „So prüfst du“/„Prüfliste“, Zurückschicken mit „Passt nicht:“-Punkten vorausgefüllt.
- Doku `doku-updates/2026-12-16o.json`.

## Unteraufgaben mit allen Feldern aus dem Chat (16.12.2026, Branch `dev`)
- `wich_vorschlag`: `unteraufgaben` als Objekte (titel, beschreibung, prioritaet, faellig, pruefer, beteiligte); alte Antworten mit reinen Titeln gehen weiter (Priorität/Beteiligte vom Haupt-Ticket).
- `WichDraftCard`: je Unteraufgabe aufklappbar mit allen Feldern; `createWichFromChat` legt sie mit Beschreibung, Priorität, Fälligkeit, Prüfer:in und Beteiligten an (`it_subticket` konnte das schon).
- Doku `doku-updates/2026-12-16n.json`.

## Kleine Punkte 26.1 + Gespräch aufgeräumt (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0106_purchase_undo_info_link.sql`: `purchase_undo` verknüpft die Info (`source_question`) und gibt die Kosten als Angabe mit; „Bei mir“ zeigt sie als €.
- `TicketQuestions` neu im Aussehen von „Bei mir“ (Liste → öffnet in „Bei mir“, Käufe als Posten); altes Fragen-/Kauf-Formular auf der Ticket-Seite entfällt (+ Neu mit Olivia).
- Olivia: Kurztext ohne fehlende Angaben (Zusatz-Vorgabe). Gespräch: Kasten, Tages-Trenner, „Ältere anzeigen“, CSS `.bl-*`.
- Doku `doku-updates/2026-12-16m.json`.

## Rückfrage zurücknehmen, Nachtrag, Gespräch im Eintrag, „Ist gekauft“ in Bei mir (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0105_followup_undo_note.sql`: `question_followup_undo` (Rückfrage an offene Frage oder nach Antwort/Info, 2 Minuten), `question_note` (Nachtrag, Z1 bleibt), `question_unsend`, Verlauf `rueckfrage_zurueckgenommen`/`nachtrag`, Meldung `frage_nachtrag`; `purchase_booked` schließt die Frage (Fall 3, Schritt 4).
- `app/bei-mir/page.tsx`: Gespräch aus `ticket_history`, Nachtrag-Formular für die wartende Seite, Modus `book`. `UndoBar` mit Art. CSS `.gespraech` in `tickets.css` (Zusatz).
- Doku `doku-updates/2026-12-16l.json`.

## Antwort zurücknehmen, Der Reihe nach durchgehen, Erledigt nach Zeit (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0104_answer_undo.sql`: `undo_state`/`undo_until` (Trigger merkt den Stand vor jeder Antwort), `question_answer_undo` (2 Minuten, nur wer geantwortet hat, nicht mehr nach Handlung der anderen Seite; Kauf-Status, Regel und Regel-Frage zurück; ungesendete Meldungen weg, schon gesendete → „Antwort zurückgenommen“), Verlauf `antwort_zurueckgenommen`, Meldung `frage_zurueck`.
- `UndoBar` (Bildschirm 1-10), Durchgehen-Ansicht (1-13/1-14) in `app/bei-mir/page.tsx`, Erledigt nach `updated_at` mit Gruppen.
- Doku `doku-updates/2026-12-16k.json`.

## Euro-Beträge im deutschen Format (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0103_euro_format.sql`: `eur_text(numeric)` (Tausenderpunkt, Komma, Cent nur wenn nicht null; ab 1 Mio. kein „######“ mehr); `purchase_report` wie 0101, alle Beträge über `eur_text`.
- Doku `doku-updates/2026-12-16j.json`.

## Betrag nur als Zahl, Senden-Fehler ohne Datenverlust (16.12.2026, Branch `dev`, WICH-26.1)
- `NewQuestion`: Betragsfeld filtert auf Ziffern und ein Komma/Punkt (max. 2 Nachkommastellen); Senden gesperrt ohne gültigen Betrag; Fehler aus `sendNew` erscheinen im Formular (`useActionState`).
- `sendNew` gibt `{ error }` zurück statt umzuleiten. Olivia-Log zeigt `en=yes/no`.
- Doku `doku-updates/2026-12-16i.json`.

## Art wählen (Frage, Info, Kauf), Olivia auf Englisch (16.12.2026, Branch `dev`, WICH-26.1)
- `NewQuestion`: Pflichtauswahl „Was ist es?“; bei Kauf ohne Betrag Eingabe Betrag + einmalig/im Monat. Prüfschritt zeigt `draft.en`, wenn vorhanden.
- `olivia.ts`: zweite Systemnachricht nach dem festen Text der Geschäftsführung (Vorgabe der Art, bei Englisch Feld `en`); die Wahl überschreibt `art`. `oliviaDraft(text, kind)` liest die Sprache.
- `sendNew`: Weg nach der Wahl (Kauf → `purchase_report`, Info → `question_inform`, Frage → `question_ask`); Kauf ohne Betrag → Fehler `costMissing`.
- Doku `doku-updates/2026-12-16h.json`.

## Ticket-Filter, Text gesperrt während Olivia schreibt, Olivia ohne Denk-Tokens (16.12.2026, Branch `dev`, WICH-26.1)
- `TicketPicker`: „Ohne Ticket“ oben, Status-Filter (Alle, Offen, je Status).
- `NewQuestion`: Text, Ticket und Empfänger gesperrt, solange Olivia schreibt; Senden-Knopf zeigt, wie viele Angaben noch offen sind.
- `complete()` mit `noThinking` (`reasoning.enabled=false`) und Zählung der Denk-Tokens; Olivia nutzt es. Grund: Log zeigte 1500 Tokens für 688 Zeichen (finish=length).
- Doku `doku-updates/2026-12-16g.json`.

## Ticket-Suchleiste, Frage ohne Ticket, Olivia liest abgeschnittene Antworten (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0102_question_without_ticket.sql`: `ticket_id` optional (Fragen, Verlauf, Käufe), `question_link_ticket` (beide Seiten, auch umhängen), Glocke ohne Ticketnummer.
- `TicketPicker`: eine Suchleiste (leer: zuletzt bearbeitet, Tippen: Treffer mit ↗-Link), gewählt als Kasten mit „Ändern“, „Ohne Ticket – später zuordnen“. `LinkTicket` in „Bei mir“ für Einträge ohne Ticket.
- Olivia: 1500 Tokens Obergrenze, Log mit Dauer/Tokens/finish_reason, abgeschnittene Antwort wird gerettet (Art, Überschrift, Kurztext). `complete()` gibt `finishReason` zurück.
- Doku `doku-updates/2026-12-16f.json`.

## Suche, Zuletzt bearbeitet, Olivia nochmal versuchen (16.12.2026, Branch `dev`, WICH-26.1)
- `/aufgaben`: Suchfeld (`q`) + Status-Filter (`status`), Zeile „Zuletzt bearbeitet“ (5). `lib/tickets/recent.ts` (Ereignisse + Frage-Verlauf, neueste zuerst).
- `/bei-mir/neu`: `components/questions/TicketPicker.tsx` (Suche, Status, zuletzt bearbeitet zuerst).
- `lib/questions/olivia.ts`: Grund ohne Olivia (zeit · fehler · unlesbar · aus), Log mit Dauer, toleranteres Lesen (```json, „frage | info“), 700 Tokens; Knopf „Nochmal mit Olivia (KI) versuchen“. Schreiber: Rolle admin → „IT & KI“.
- „Bei mir“: Leiste mit den Zeichen entfernt (Caleb).
- Doku `doku-updates/2026-12-16e.json`.

## Bei mir: „+ Neu“ – Olivia (KI) schreibt die Frage (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0101_olivia_facts.sql`: `ticket_questions.facts` (Angaben, „offen“), `question_clean_facts`; `question_ask`, `question_inform`, `purchase_report` mit Angaben (purchase_report auch mit Olivias Überschrift und Originaltext); Kosten immer als erste Angabe.
- `lib/questions/olivia.ts`: fester Auftrag aus dem Baupaket (unverändert), JSON prüfen, 10 Sekunden, sonst ohne Olivia (erster Satz = Überschrift). `oliviaDraft`, `sendNew` in `lib/questions/actions.ts`.
- `/bei-mir/neu` + `components/questions/NewQuestion.tsx`: Schreiben → Weiter → prüfen (Angaben, was fehlt, Antworten zum Antippen) → Senden / Text ändern. „+ Neu“ oben rechts in Bei mir, „Mit Olivia (KI) schreiben“ auf der Ticket-Seite; Angaben im geöffneten Eintrag.
- Doku `doku-updates/2026-12-16d.json`.

## Bei mir: Arten klar unterscheidbar (16.12.2026, Branch `dev`, WICH-26.1)
- Eigenes Zeichen und eigene Farbe je Art: ? Frage (blau) · ✓ Antwort (grün) · i Info (grau) · € Kauf (orange, „Kauf – Frage / Info / Antwort“) · § Regel (lila) · ↩ Rückfrage (petrol) · ↺ Rückgängig machen (rot). Erklärung als Leiste unter den Reitern.

## Bei mir: Frage und Ticket klar getrennt (16.12.2026, Branch `dev`, WICH-26.1)
- Liste: „Frage zu WICH-15 · …“ statt Ticketnummer am Ende. Geöffnete Frage: eigener, gestrichelter Kasten „Gehört zu Ticket WICH-15 – Titel · Ticket öffnen ›“ über der Überschrift.

## Bei mir im Aussehen des Baupakets (16.12.2026, Branch `dev`, WICH-26.1)
- `app/bei-mir/tickets.css`: `tickets.css` aus dem Baupaket der Geschäftsführung, unverändert (nur `v2`); Dunkel folgt `html.dark`; Ergänzungen `.bm` (Seite statt Laptop-Rahmen, Handy: Liste und Ticket getrennt).
- `app/bei-mir/page.tsx` neu: Reiter Bei mir · Bei der anderen Seite · Erledigt · Regeln · Geld; Liste (`ball`, Gruppen `gr`) links, Ticket (`t-inhalt`, `fakten`, `t-unten`) rechts; Auswahl über `?f=`.
- `components/questions/DetailActions.tsx`: Knöpfe unten (Antworten, Gesehen/Rückfrage, Rückfrage beantworten, Rückgängig machen, Antwort ändern).
- i18n `questions.v2`. Doku `doku-updates/2026-12-16c.json`.

## Bei mir: Kauf rückgängig machen (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0100_purchase_undo.sql`: Status `rueckgaengig` für Fragen und Käufe; `question_answer` – Nein nach dem Buchen → „Rückgängig machen“ bei IT & KI (Glocke/Handy `frage_rueckgaengig`); `purchase_undo` (gekuendigt · zurueckgegeben · bleibt) mit Info an die Geschäftsführung; `ends_on`; Monatsstand zählt Gekündigtes bis Monatsende; Erinnerung auch für offene „Rückgängig machen“.
- UI: Karte „… rückgängig machen“ mit „Gekündigt melden“ bzw. „Ist zurückgegeben“ / „Geht nicht zurück“; Käufe-Liste zeigt „gekündigt · 31.12.2026“.
- Doku `doku-updates/2026-12-16b.json` (mit Rückfrage nach einer Antwort).

## Bei mir: „Rückfrage“ auch nach einer Antwort (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0099_followup_after_answer.sql`: `question_followup` – wer gefragt hat, kann nach einer Antwort statt „Gesehen“ eine Rückfrage stellen. Die beantwortete Frage wird erledigt, eine neue Frage geht an die andere Seite mit „Es geht um: … – Antwort: …“ (wie bei Infos, Regel A6).
- `components/questions/SeenBox.tsx`: „Gesehen“ und „Rückfrage“ als zwei gleich große Knöpfe, für Infos und für Antworten.

## Bei mir: ein Klick = einmal gesendet, „Kauf melden“ sichtbar (16.12.2026, Branch `dev`, WICH-26.1)
- `components/questions/PendingButton.tsx`: Knopf ist gesperrt, solange gesendet wird (vorher kam bei Doppelklick die Frage zweimal); in allen Formularen von „Bei mir“ und „Fragen zu diesem Ticket“.
- `lib/questions/actions.ts`: Meldungen aufs Handy werden mit `after()` erst nach der Antwort an den Browser gesendet – der Klick reagiert sofort.
- „Kauf melden“ für IT & KI (Rolle admin), auch wenn die Person zusätzlich die Rolle Geschäftsführung hat.

## Bei mir: Erinnerung, Infos, Käufe, Regeln (16.12.2026, Branch `dev`, WICH-26.1)
- Migration `0098_questions_info_money_rules.sql`: `public_holidays` (Bayern bis Ende 2027), `is_working_day`, `next_working_day_8`; `ticket_questions.kind` (frage | info | regel), `remind_at` per Trigger, `question_remind_due` (genau einmal, für den geplanten Lauf); `question_inform`; `question_answer`/`question_followup`/`question_seen` neu (Info, Kauf-Entscheid, G6-Regelfrage); `ticket_settings` (50 € / 200 €), `it_purchases`, `purchases_month_total`, `purchase_report`, `purchase_booked`, `ticket_limits_set`; `ticket_rules` + `ticket_rule_set`; `question_partners` mit `management`.
- `/api/cron`: Schritt 5 – Erinnerungen + offene Handy-Meldungen senden.
- UI: Ticket-Seite Frage/Info (`AskForm`), „Kauf melden“, Liste der Käufe mit „Ist gebucht“; Karten für Info und Regel; „Bei mir“ mit Reihenfolge Fragen vor Infos und Bereich „Regeln und Grenzen“.
- Doku `doku-updates/2026-12-16a.json`.

## Bei mir: Fragen zu einem Ticket + Meldungen aufs Handy (15.12.2026, Branch `dev`, WICH-26.1)
- Migration `0097_ticket_questions_push.sql`: Tabellen `ticket_questions`, `ticket_history` (nur ergänzen), `push_devices`, `push_messages`; Funktionen `question_ask`, `question_answer` (auch „Antwort ändern“), `question_followup`, `question_followup_answer`, `question_seen`, `question_partners`, `push_device_save/remove`; „Wer ist dran“ berechnet (`question_with`). Glocke: `frage_neu`, `frage_antwort`, `frage_rueckfrage`. Nur Rollen admin/management.
- `lib/push/webpush.ts` (VAPID ES256 + aes128gcm mit node:crypto), `lib/push/send.ts` (offene Meldungen senden, tote Geräte löschen), `scripts/vapid-keys.mjs` (Schlüssel einmalig in die .env), `public/sw.js` (Service Worker: Meldung zeigen, Klick öffnet „Bei mir“), `proxy.ts` lässt `/sw.js` ohne Anmeldung durch.
- `lib/questions/actions.ts`, `components/questions/*` (PushToggle, AnswerBox, QuestionCard, TicketQuestions), Seite `/bei-mir`, Ticket-Seite „Fragen zu diesem Ticket“, Menüpunkt „Bei mir“ (management + admin), i18n `questions`.
- Doku `doku-updates/2026-12-15b.json`.

## Eine Chat-Sprache, keine Herkunft in Texten, kurze Freigabe-Karten (15.12.2026, Branch `dev`, WICH-25, WICH-7.8, WICH-7.9)
- `lib/ai/answerLang.ts` (neu): `CHAT_LANG_KEY`, `chatLang`, `answerLangRule`. Das Sprachfeld neben „Diktieren“ ist die Antwortsprache: `ChatWidget.tsx` schickt `lang`, `api/chat/route.ts` und `api/agent-chat/route.ts` nehmen die Regel „Antworte IMMER auf …“; `AgentChat.tsx` liest dieselbe Einstellung (Diktat, Vorlesen, Antwort).
- i18n: Herkunftsangaben entfernt („(Geschäftsführung, 07.12.2026)“, „Vorschlag Marketingleitung“, „Liste der Geschäftsführung“ u. a.); wer entscheidet / wer darf bleibt.
- `app/marketing/page.tsx`: Freigaben und Rückfragen mit kurzem Titel (`aiTitel` aus `lib/marketing/heute.ts`), ganzer Auftrag in „Auftrag anzeigen“ (zu); Listen Umsetzen / In Arbeit / Zuletzt erledigt nur Titel. i18n `marketing_dash.showBrief`.
- Doku `doku-updates/2026-12-15a.json`.

## Niclas' Punkte: eine Frage, Offen für mich, alle Quellen, Rollen, Einzahl (14.12.2026, Branch `dev`, WICH-6, WICH-7.8)
- `lib/ai/oneQuestion.ts` (neu): erste Frage bleibt, weitere fallen weg. Genutzt in `ChatWidget.tsx` (Anzeige), `api/chat/route.ts` (Speichern + Schlussregel im Auftrag), `AgentChat.tsx` + `api/agent-chat/route.ts`; `deploy/ki_team_dienst.py` `one_question` für Rückfragen „angabe_fehlt“.
- `app/page.tsx`: „Offen für mich“ = zugewiesen ODER Freigabe im KI-Team (route_approver) ODER Prüfung (reviewer).
- `LandkreiseSection.tsx`: Spalte „… (alle Quellen)“, Satz „Das heißt“ entfernt.
- `lib/i18n-count.ts` (neu) `singularOne`: „1 Kampagnen“ → „1 Kampagne“ (auch Anzeigen, Leads, Tickets) in Kategorien, Landkreise, Vorschläge, Anzeigen.
- i18n: Rollen statt Namen (Geschäftsführung / Marketingleitung).
- Doku `doku-updates/2026-12-14g.json`.

## Ingo (KI) und Olivia (KI): neue Bilder und Adressen (14.12.2026, Branch `dev`, AUF-6)
- `web/public/agenten/ingo.jpg`, `ingo-buero.jpg`, `olivia.jpg`, `olivia-buero.jpg`: neue Personalbilder von Niclas (512×512 Porträt, 1200×851 Profil).
- `lib/ai/agents.ts`: `AGENT_SLUGS`, `agentPath`, `agentIdFromSlug`. `/ki-team/[id]`: Adresse mit öffentlichem Namen, /ki-team/felix und /ki-team/lena leiten dauerhaft weiter. Links in `ki-team/page.tsx`, `Standup.tsx`, `ChatWidget.tsx` über `agentPath`.
- Doku `doku-updates/2026-12-14f.json`.

## Anton-Aufgaben: richtige Aufgabe, kurzer Titel (14.12.2026, Branch `dev`, WICH-7.9)
- Migration `0096_anton_task_choice.sql`: `anton_punkt_umsetzen` und `anton_regeln_korrigieren` – Suchauftrags-Anzeigen → Aufgabe 2 („Wofür: Suchauftrag“), sonst Aufgabe 1 mit „Sorge der Eigentümer: wie in der bisherigen Anzeige“.
- `web/src/lib/marketing/heute.ts`: Aufgaben aus Antons Karten zeigen unter Heute/Plan ihren Titel; andere Listenzeilen auf 140 Zeichen gekürzt.
- Doku `doku-updates/2026-12-14e.json`.

## Anton: klarere Karten + Regeln korrigieren (14.12.2026, Branch `dev`, WICH-7.9)
- `deploy/anton_anzeigen.py`: Felder `problem`, `wirkung`, `sicher` (Regeln im Auftrag, Zahlenprüfung auch für `problem`, Übersetzung); Ziel Kosten je Verkäufer-Lead aus `kennzahlen_ziele` im Datenblock + „im Ziel/über dem Ziel“ je Anzeige; Regel „zuerst das Ziel“; Hinweis nur für echte Verstöße.
- Migration `0095_anton_rules_fix.sql`: `ki_umsetzung.art` (aenderung · regeln), eindeutig je Karte und Art; `anton_regeln_korrigieren(p_punkt)` → Theo, Aufgabe 1, nur die Verstöße; `anton_punkt_umsetzen` prüft nur die eigene Art; `ki_punkte_get` mit `regeln_key`.
- `AntonPunkte.tsx`: Problem, Wirkung, Kennzeichen „Vermutung – erst prüfen“, Knopf „Regeln korrigieren → Theo“. `antonActions.ts`: `fixRules`. i18n `anton.fields.problem/wirkung/guess`, `anton.act.rules/rulesStarted`.
- Doku `doku-updates/2026-12-14d.json`.

## Anton: Karten umsetzen (14.12.2026, Branch `dev`, WICH-7.9)
- Migration `0094_anton_follow_up.sql`: Tabelle `ki_umsetzung` (je Karte einmal, was gestartet wurde); `anton_punkt_umsetzen(p_punkt, p_aktion)` startet eine KI-Aufgabe über `ki_task_start` (text/varianten → Theo 1, seite → Theo 21, bild → Greta 3 nur wenn eingeschaltet; Prüfung Paula, Freigabe = Freigabe von Antons Bewertung) oder legt ein AUF-Ticket für diese Person an (budget, pausieren, einschalten, umschichten, video, bild ohne Greta). `ki_punkte_get` liefert die Umsetzung je Karte.
- `deploy/anton_anzeigen.py`: Feld `aktion` je Karte (`ACTIONS`, Rückfall aus dem Urteil); `attach_followups` + `followup_lines`: Umsetzung der letzten 42 Tage je Anzeige mit Zahlen 7 Tage vorher / seitdem im Datenblock; Regel: zuerst sagen, ob es gewirkt hat.
- `AntonPunkte.tsx`: Block „Umsetzen“ je Karte (Auswahl mit Ziel, Knopf), danach Link zur Aufgabe. `antonActions.ts`: `startFollowUp`. i18n `anton.act`.
- Doku `doku-updates/2026-12-14c.json`.

## Arbeitgeber & Wachstum wieder Marketing (14.12.2026, Branch `dev`, WICH-7.8)
- Migration `0093_employer_marketing.sql`: `meta_non_marketing_campaigns()` liefert keine Kampagne mehr → `meta_ads_daily_marketing` = alle Meta-Tage, alle Kennzahlen aus 0091 zählen die Kampagnen wieder. `meta_ads_search`: „marketing“ = alle, `personal` nach CPM, `non_marketing` immer 0. `kennzahlen_anzeigen_kategorie`: `personal` nach Ausgaben. `meta_kategorie_vorschlag`/`meta_kreis_vorschlag`: „_“ zählt als Leerzeichen, Typ-Kürzel eg/sa/rt; Arbeitgeber-Kampagne ohne Landkreis im Namen → „Alle Landkreise (übergreifend)“.
- `deploy/anton_anzeigen.py`: Gruppe `personal` wieder dabei (nach Vertrauen), gemessen wie Vertrauen, Bewerbungen als Zusatz.
- `AdsList.tsx`: Kategorie Arbeitgeber & Wachstum normal in der Auswahl, Bereich „nicht Marketing“ und Link entfernt. `KennzahlenSection.tsx`: Galerie-Ansicht „Arbeitgeber & Wachstum“ zurück (Impressionen, CPM, Bewerbungen). `KategorienSection.tsx`: Stufe 1, Impressionen + CPM. `AntonPunkte.tsx`: Kacheln wie Vertrauen.
- i18n: Bezeichnungen „Arbeitgeber & Wachstum“ / „Employer & growth“; Schlüssel `notMarketingGroup`, `nonMarketingLink`, `onlyMarketing`, `allLink` (marketing_ads) und `kennzahlen.kategorien.outside` entfernt.
- Doku `doku-updates/2026-12-14b.json`.

## Meta-Abruf: kleinere Seiten bei zu vielen Daten (14.12.2026, Branch `dev`, WICH-23)
- `deploy/kennzahlen_meta.py`, `Meta.all_pages`: Bei Meta-Fehler Code 1 („Please reduce the amount of data“) wird dieselbe Seite mit halber Größe neu angefragt, bis höchstens 12 je Seite. Seit 12.12. scheiterte der Abruf der Anzeigen (Texte, Status, Bilder, Videos) daran; die Tageszahlen liefen weiter.
- Doku `doku-updates/2026-12-14a.json`.

## E-Mail-Anhänge – Prüfung (11.12.2026, Branch `dev`, WICH-24)
- `deploy/onoffice_email_probe.py --attachments`: die 10 neuesten eingehenden E-Mails – welche Anhänge hängen daran, und lässt sich jeder über die Immobilie, den Kontakt oder den Eintrag selbst laden? Druckt nur Dateityp und Größe, keine Namen, keinen Inhalt; speichert nichts.

## E-Mails direkt lesen (11.12.2026, Branch `dev`, WICH-24)
- Neue Seite `app/emails/[id]/page.tsx`: eine E-Mail mit Text, live aus onOffice (`emailEntry` in `lib/onoffice/emails.ts`, Text je Immobilie oder – ohne Immobilie – je Kontakt). Nur eigene E-Mails, Admins alle. Text nur als reiner Text, nie als HTML. Blick wird protokolliert („Maklerbuch-Eintrag“ bzw. „E-Mail-Liste“ mit Eintragsnummer).
- Kontakte, die onOffice doppelt verknüpft, erscheinen nur einmal (vorher „Niclas Wich, Niclas Wich“).
- Liste: ganze Zeile öffnet die E-Mail (vorher nur „Öffnen“ über die Objektseite und nur bei E-Mails mit Immobilie).
- i18n `emails` (open, notFound, noText, detailNote, note).
- Doku `doku-updates/2026-12-11c.json`.

## E-Mails aus onOffice, live und nur lesen (11.12.2026, Branch `dev`, WICH-24)
- Neue Seite **E-Mails** (`app/emails/page.tsx`, Menü „Arbeit“): die E-Mail-Aktivitäten aus dem onOffice-Maklerbuch, live gelesen (`lib/onoffice/emails.ts`), 50 je Seite, neueste zuerst, Filter Eingang/Ausgang. Jede Person sieht die E-Mails ihres onOffice-Benutzers (wie in onOffice, Profilfeld „onOffice-Benutzer“); Admins wählen eine Person oder „Alle“. „Öffnen“ zeigt den Text auf der Objektseite (Maklerbuch-Eintrag, bestehender Code).
- Nichts wird gespeichert; kein nächtlicher Abruf. Migration **0092**: `log_onoffice_view` kennt den Bereich „emails“ (Liste, Objekt „0“, Detail = onOffice-Benutzernummer); Admin › Einsicht Kundendaten zeigt ihn als „E-Mail-Liste“.
- Ohne onOffice-Zugang (Testversion) zeigt die Seite einen Hinweis statt Daten.
- i18n `emails`, `shell.nav.emails`, `admin.act.onofficeAreas.emails`; Menü-Symbol Mail.
- Doku `doku-updates/2026-12-11b.json`.

## E-Mail-Aktivitäten aus onOffice – Strukturprüfung (11.12.2026, Branch `dev`, WICH-24 Schritt 1)
- `deploy/onoffice_email_probe.py` (neu): zählt die E-Mail-Aktivitäten in onOffice (Aktionsarten, Typen, Jahre, Benutzer-Nr., Verknüpfung mit Immobilie/Kontakt, Datumsbereich) und prüft an fünf E-Mails nur, welche Felder `fullmail` liefert und wie lang der Text ist. Nachtrag 11.12.: ohne Immobilie kam kein Text zurück – zusätzlich Abfrage je Immobilie (`estateid`, wie im Beispiel von onOffice), wieder nur Feldnamen und Längen. Druckt keine Namen, Adressen, Betreffs oder Texte; speichert nichts; nur lesen.
- Doku `doku-updates/2026-12-11a.json` (Entscheidungslog).

## Nur Marketing in den Marketing-Zahlen (10.12.2026, Branch `dev`, WICH-7.8)
- Migration **0091**: Kategorie „personal“ heißt jetzt „Personal & Arbeitgeber“ (Stellenanzeigen + Team zeigen); Vorschlag aus dem Kampagnennamen erkennt auch Bürokraft, Büromanager, Videograf, Fotograf, Team, Ausbildung. Neue Sicht `meta_ads_daily_marketing` (Meta-Tage ohne diese Kampagnen); neu angelegt mit dieser Quelle, sonst unverändert: `kennzahlen_monat`, `kennzahlen_kampagnen`, `kennzahlen_anzeigen`, `kennzahlen_trichter`, `kennzahlen_kurs`, `kennzahlen_landkreise`, `kennzahlen_vorschlaege`. `meta_ads_search`: Standard „marketing“, Anzahl `non_marketing`.
- Weiter mit allen Kampagnen: Kategorien-Übersicht (Karte „Personal & Arbeitgeber – nicht Marketing“), Marketing › Anzeigen über den kleinen Link, Morgen-Check, Meldung neuer Kampagnen.
- `deploy/anton_anzeigen.py`: Anton bewertet nur Marketing-Anzeigen (ohne „personal“).
- App: Galerie ohne Ansicht „Personal“; Marketing › Anzeigen standardmäßig nur Marketing, darunter kleine Links „Nicht Marketing ansehen“ und „Alle Anzeigen“. i18n angepasst.
- Doku `doku-updates/2026-12-10e.json`.

## Hauptlandkreise und „Weitere Landkreise“ (10.12.2026, Branch `dev`, WICH-7.8)
- Migration **0090**: `wich_main_districts()` = Kronach, Kulmbach, Bayreuth, Sonneberg, Coburg, Lichtenfels, Bamberg, Hof; `wich_kreise()` dazu „Weitere Landkreise“ und „Alle Landkreise (übergreifend)“ (vorher „Oberfranken (übergreifend)“ – Sonneberg liegt in Thüringen). Bestehende Zuordnungen umgestellt (Forchheim/Wunsiedel → Weitere Landkreise). Vorschlag aus dem Kampagnennamen angepasst. `kennzahlen_landkreise`: Aufträge/Verkäufe mit PLZ außerhalb der 8 zählen unter „Weitere Landkreise“. Bis zu 10 Landkreise je Kampagne.
- `components/marketing/LandkreiseSection.tsx`, `lib/marketing/kreisActions.ts`, i18n `kennzahlen.landkreise` (allDistricts, otherDistricts, note).
- Doku `doku-updates/2026-12-10d.json`.

## Alle Meta-Anzeigen durchsuchen (10.12.2026, Branch `dev`, WICH-23)
- Migration **0089**: `meta_ads.effective_status` (Auslieferungsstatus wie im Werbeanzeigenmanager), `meta_ads.end_time` (frühestes Ende von Anzeigengruppe/Kampagne); `meta_ads_search(search, state, category, order, page)` – alle Anzeigen mit Zahlen über die ganze Laufzeit, Kategorie, Status (läuft · pausiert · beendet · archiviert · in Prüfung/Problem) und Rangliste nach dem Maßstab der Kategorie (Mindestmenge: 3 Verkäufer-Leads / 3 Bewerbungen / 100 Klicks / 10.000 Impressionen). Nur Admins.
- `deploy/kennzahlen_meta.py`: holt zusätzlich `effective_status`, `adset{end_time}`, `campaign{stop_time}` (nur lesen).
- App: neuer Reiter **Marketing › Anzeigen** (`components/marketing/AdsList.tsx`): Suche, Status mit Anzahl, Kategorie, Sortierung, „Beste laufende“ / „Beste aller Zeiten“, Text, Video und Karussell je Anzeige, 40 je Seite.
- i18n `marketing_ads`, `marketing_dash.tabAds`. Neue Namen im Code auf Englisch.
- Doku `doku-updates/2026-12-10c.json`.

## Kennzahlen in vier Gruppen (10.12.2026, Branch `dev`, WICH-7.8)
- `components/marketing/KpiGroup.tsx` (neu): Gruppe mit kleiner Überschrift, Frage und dünner Linie links.
- `components/marketing/KennzahlenSection.tsx`: Reiter Kennzahlen in vier Gruppen – Überblick (Auf Kurs, Quoten, Leads je Woche, Vorschläge) · Werbekosten (Kacheln, Landkreise, Kategorien, Monate, Kampagnen) · Ergebnis (Trichter, Aufträge, Zielrechner, Quartale, Rendite je Kampagne) · Die Anzeigen (Galerie, Anton). Reihenfolge unverändert.
- i18n `kennzahlen.groups` (de/en).
- Doku `doku-updates/2026-12-10b.json`.

## Obere Leiste und Reiter bleiben stehen (10.12.2026, Branch `dev`, WICH-22.2, WICH-22.3)
- `components/shell/StickyTop.tsx` (neu) in `app/layout.tsx`: Offline-Leiste, „Ansehen als“-Leiste und obere Leiste bleiben beim Scrollen oben; die echte Höhe steht in der CSS-Variable `--topbar-h`. `OfflineBar` und `ViewAsBanner` sind selbst nicht mehr sticky.
- `app/globals.css`: Klasse `tabs-sticky` (Reiterleiste direkt unter der oberen Leiste), Sprungziele (`#anzeigen`, `#kurs`, …) landen unter beiden Leisten.
- Reiter bleiben stehen: Marketing (`app/marketing/page.tsx`), Admin (`components/admin/AdminTabs.tsx`), Aufgaben & Tickets (`components/tickets/TasksHeader.tsx`, jetzt ohne umschließendes div).
- Wiki-Navigation und Ticket-Seitenleiste rutschen nicht mehr unter die obere Leiste.
- Doku `doku-updates/2026-12-10a.json`.

## Zurück-Knopf in der oberen Leiste (09.12.2026, Branch `dev`)
- `components/shell/BackButton.tsx` (neu) in `app/layout.tsx`: einen Schritt zurück in der App, sonst eine Ebene höher; auf dem Dashboard ausgeblendet. Sprachdateien. Doku `doku-updates/2026-12-09l.json`.

## Karussells: alle Karten für uns und Anton (09.12.2026, Branch `dev`, WICH-7.5)
- Migration **0088**: `meta_ads.karten`, `karten_bild_pfad`, `karten_quelle`; Ansicht `kennzahlen_anzeigen` mit `karten_bild_pfad`, `karten`.
- `kennzahlen_meta.py`: je Karussell alle Kartenbilder in den Speicher, alle Karten als ein Bild (ffmpeg xstack), Überschrift/Text je Karte; höchstens 40 je Nacht.
- `anton_anzeigen.py`: Karussells mit allen Karten (Bild + „Karte N: …“ im Datenblock), Regel „Karussell (N Karten):“.
- App: „Alle Karten ansehen“ (`KartenAnsehen.tsx`, Route `/marketing/anzeigenkarten/<adId>`) in Galerie und auf Antons Karten. Sprachdateien. Doku `doku-updates/2026-12-09k.json`.

## Anton sieht die Videos, echter Video-Player (09.12.2026, Branch `dev`, WICH-7.5)
- Migration **0087**: `meta_ads.video_id`, `video_seite`, `video_laenge`, `video_bild_pfad`, `video_quelle`, `video_geladen_am`; Ansicht `kennzahlen_anzeigen` mit `video_bild_pfad`, `video_laenge`.
- `kennzahlen_meta.py`: merkt sich Video und Seite; neue Videos → Seitenschlüssel → Videodatei → 4 Standbilder (ffmpeg, 2 × 2) in den Speicher, Video gelöscht; höchstens 25 je Nacht.
- `anton_anzeigen.py`: Video-Anzeigen mit Standbildern statt Titelbild; neue Regel „Video (4 Standbilder, X s)“, nichts über Ton.
- App: Route `/marketing/anzeigenvideo/<adId>/datei` (kurzlebiger Link zur Videodatei), `VideoAbspielen.tsx` mit eigenem Player und Rückfall auf Metas Vorschau. Sprachdateien. Doku `doku-updates/2026-12-09j.json`.

## „Sind wir auf Kurs?“: 2 × 2, drei Monate, „Schnitt“ (09.12.2026, Branch `dev`, WICH-21)
- Kacheln 2 × 2 statt 4 nebeneinander; Balken und „Schnitt“ wieder über die drei Monate davor; „üblich“ heißt jetzt „Schnitt“ („über/unter dem Schnitt“); Jahreszeile unter den Kacheln entfernt.

## „Sind wir auf Kurs?“: zwei Monate, klarere Quelle (09.12.2026, Branch `dev`, WICH-21)
- Balken: dieselben Tage der zwei Monate davor + jetzt; „Üblich“ = Schnitt der zwei ganzen Monate davor.
- Kachel „Verkäufer-Leads (Website, VibeTrack)“; Erklärung, warum die Akquise-Quoten andere Lead-Zahlen haben.
- Euro-Kacheln mit kleinerer Schrift (passt in eine Zeile), Ziel als „≤ 375 €“.

## „Sind wir auf Kurs?“ kompakter, Zahlen beim Zeigen (09.12.2026, Branch `dev`, WICH-21)
- `KursSection.tsx` neu: je Kachel Jetzt · Bei diesem Tempo · Ziel/üblich, eine Markierung, Balken mit Zahlen bei Maus/Tippen, Jahr in einer Zeile, Erklärungen ausklappbar. Wenige Meta-Leads (< 5) → grau.
- `kurs.ts`: Jahr und laufender Monat zählen ab dem ersten Tag mit Daten (Website-Leads gab es im Jahr 0 statt richtig); `zielJahr`.
- `ZieleUeberblick.tsx`: nur noch Quoten und ROAS (Aufträge und Werbekosten je Anfrage oben); Wochen-Diagramm mit Zahlen beim Zeigen. Neu: `components/ui/HoverZonen.tsx`, auch für die Leads-Linie auf „Heute“. Sprachdateien. Doku `doku-updates/2026-12-09i.json`.

## „Sind wir auf Kurs?“ im laufenden Monat und Jahr (09.12.2026, Branch `dev`, WICH-21)
- Migration **0086**: `kennzahlen_kurs()` (Tageszahlen seit 1.1. des Vorjahres bis gestern: Aufträge, Verkäufer-Leads, davon Meta, Werbekosten; erster Tag je Quelle; nur Admins).
- App: `lib/marketing/kurs.ts` (Arbeitstage mit bayerischen Feiertagen, Soll bis heute, Hochrechnung, Vergleiche), `KursSection.tsx` oben im Reiter Kennzahlen, Aufträge-Kachel auf „Heute“ mit dem laufenden Monat. Sprachdateien. Doku `doku-updates/2026-12-09h.json`.

## Morgen-Check: laufen die automatischen Abläufe? (09.12.2026, Branch `dev`)
- Migration **0085**: `morgen_check_liste()` (sechs Prüfungen), `morgen_check()` (Admins), `morgen_check_abo()`, `morgen_check_melden()` (nur Dienst), Tabelle `morgen_check_abo`, Benachrichtigungsart `morgen_check`.
- `deploy/morgen_check.py` (neu): 06:50, schickt nur bei gelb/rot eine Benachrichtigung an Admins, die es eingeschaltet haben.
- App: `/admin/morgen-check` (Liste, „Was tun“, Log-Befehl, Ein/Aus), Karte oben auf dem Dashboard für eingeschaltete Admins, Reiter im Admin-Bereich, Link der Benachrichtigung. Sprachdateien. Doku `doku-updates/2026-12-09g.json`.

## Akquise-Umzug Teil 1: Tabellen ohne Kundendaten (09.12.2026, Branch `dev`, WICH-18)
- Migration **0084**: `akquise_kopie` (nur zehn erlaubte Tabellen, Prüfregel), `akquise_kopie_laeufe`, `akquise_kopie_stand()` (nur Admins).
- `deploy/akquise_kopie.py` (neu, nur Standardbibliothek): vollständige Kopie je Tabelle alle 30 Minuten, Schutz gegen plötzlich leere Antworten, `--probe`, `--nur`.
- App: `/admin/akquise` (Stand je Tabelle, Teil 2, Niclas’ Ziele aus der Akquise), Reiter im Admin-Bereich. Sprachdateien. Doku `doku-updates/2026-12-09f.json`.

## Ziele: feste Mindestwerte, Ziel = Schnitt der letzten drei Monate (09.12.2026, Branch `dev`, WICH-7.8)
- Migration **0083**: Mindestwerte von Niclas in `kennzahlen_ziele` (wert = minimum); `kennzahlen_ueberblick()` liefert zusätzlich `monate` (letzte drei abgeschlossene Monate).
- App: `lib/marketing/ziele.ts` (Monatswert, Ziel aus dem Schnitt), `ampelZiel()` in `ampel.ts`; `ZieleUeberblick.tsx` (letzter Monat, Ziel/Minimum, neue Ampel, Formular nur Minimum + Gelb-Grenze), `zielActions.ts`, „Heute › Die Lage“. Sprachdateien. Doku `doku-updates/2026-12-09e.json`.

## Marketing „Plan“ › Woche und › Wo es hängt (09.12.2026, Branch `dev`, WICH-7.8)
- Migration **0082**: `marketing_plan_basis()` (Aufgaben aus Vorschlägen aller Personen, „seit“ je offenem KI-Ticket; nur Admins).
- App: Reiter „Plan“ (`components/marketing/PlanSection.tsx`, `lib/marketing/plan.ts`, `lib/marketing/planActions.ts`), `aiTitel()` aus `heute.ts` gemeinsam genutzt; Sprachdateien. Doku `doku-updates/2026-12-09d.json`.

## KI-Assistenten: Porträts fürs Marketing-Team, Felix → Ingo, Lena → Olivia (09.12.2026, Branch `dev`, AUF-5, AUF-6)
- AUF-5: Porträts (512 × 512) und Profilbilder (1200 px breit) für Theo, Paula, Anton, Ben, Greta, Carla, Hugo in `web/public/agenten/`; `marketing.ts` (`avatar`, neues `photo`), Profilseite `ki-team/marketing/[id]` zeigt das Bild oben.
- AUF-6: angezeigte Namen Ingo (KI) und Olivia (KI) – `agents.ts`, Chat-Anweisungen (`api/chat/route.ts`, mit Hinweis auf die alten Namen), `agentProfile.ts`, Sprachdateien, `wiki_uebersetzen.py`; Kennungen `felix`/`lena` bleiben. Bilder `ingo*.jpg`/`olivia*.jpg` vorerst Kopien der alten Porträts, bis die neuen da sind. Alt-Text der Profilbilder geschlechtsneutral.
- Doku `doku-updates/2026-12-09c.json` (Wiki-Seiten mit den neuen Namen, Neu in Wich Intern, Entscheidungslog).

## Meine Notizen ohne Deutsch-Hinweis (09.12.2026, Branch `dev`)
- `NotesCard.tsx`: kein „Please write in German“ mehr unter dem Notizfeld – Notizen sieht nur man selbst. Das Textfeld hat dadurch wieder die volle Breite.

## Ziele nach Niclas, ROAS statt Kosten je Auftrag (09.12.2026, Branch `dev`, WICH-7.8)
- Migration **0081**: `kennzahlen_ziele.minimum` und `.gelb_bis`, Schlüssel `roas`; Werte von Niclas (10/13, 43/50, 50/60, 21/30, 375 €/500 €, ROAS 6); `kennzahlen_ziel_setzen()`; `kennzahlen_ueberblick()` liefert Minimum und Gelb-Grenze.
- App: `ZieleUeberblick.tsx` (Minimum als Strich, „unter dem Minimum“, ROAS grau, Formular mit Ziel + Minimum bzw. Gelb-Grenze), `lib/marketing/ampel.ts` (Gelb-Grenze), `zielActions.ts`; „Heute › Die Lage“: Werbekosten je Anfrage statt je Auftrag, Monatsname des gezeigten Monats korrigiert. Sprachdateien. Doku `doku-updates/2026-12-09b.json`.

## WICH-18: Akquise-Schnittstelle ansehen (09.12.2026, Branch `dev`, WICH-18)
- `deploy/akquise_probe.py` (neu, nur Standardbibliothek): ruft nur die Übersicht der Lese-Schnittstelle ab und zeigt Tabellen, Spalten und Zeilenzahl – keine Zeilen, keine Dokumente, keine Kundendaten.
- Doku `doku-updates/2026-12-09a.json` (Entscheidungslog: Schnittstelle statt Turso/Vercel, Finanzen ziehen nicht um, Antworten von Niclas).

## Heute: zwei kleine Korrekturen (08.12.2026, Branch `dev`, WICH-7.8)
- Antons Anzeigen-Bewertung heißt in der Liste jetzt „Anzeigen bewerten: Laufende Anzeigen“ (Aufgabe + Umfang) statt des langen deutschen Auftragstexts – auch auf Englisch richtig.
- „Läuft ohne dich“: klarer Satz („Das KI-Team ist gerade frei. Eine Aufgabe liegt bei Kollegen.“). Sprachdateien.

## Marketing „Heute“ – was mich heute braucht (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0080**: `marketing_hebel` (Hebel und Minuten je Art, Niclas’ Vorschlag aus Fassung 6), `marketing_heute_basis()` (Hebel, heute erledigt, meine Aufgaben aus Vorschlägen), `marketing_hebel_set()` (nur Admins).
- App: neuer erster Reiter „Heute“ (`components/marketing/HeuteSection.tsx`, `lib/marketing/heute.ts` – wiederverwendbar für WICH-11, `lib/marketing/hebelActions.ts`); „KI bei der Arbeit“ jetzt unter `?tab=team` (Sprungmarke `#t-<Ticket>` je Karte, Freigabe-Benachrichtigung führt direkt dorthin).
- Aufgeräumt: `lib/marketing/vorschlagText.ts` und `lib/marketing/ampel.ts` gemeinsam für Kennzahlen und Heute; Vorschläge auf „Heute“ ohne Haushalts-Regeln, Aktionen kehren nach „Heute“ zurück. Sprachdateien. Doku `doku-updates/2026-12-08m.json`.

## Neue Kampagnen fragen nach Landkreis und Kategorie (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0079**: Benachrichtigungsart `kampagne_neu`, `meta_kampagnen_gemeldet` (heutige Kampagnen vorbelegt), `meta_neue_kampagnen_melden()`; `kennzahlen_vorschlaege`: Regel „kategorie“ = nicht bestätigt, neue Regel „landkreis“.
- `kennzahlen_meta.py`: ruft nach den Tageszahlen `meta_neue_kampagnen_melden` auf.
- App: Link der Benachrichtigung zur Landkreis-Zuordnung, Vorschlags-Karte „landkreis“, Sprachdateien. Doku `doku-updates/2026-12-08l.json`.

## Landkreise: was die Werbung je Landkreis bringt (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0078**: `plz_landkreis` (440 PLZ aus dem Akquise-Tool), `onoffice_auftraege.plz/ort`, `meta_kampagnen_kreis` + `meta_kreis_vorschlag/_set/_vorschlaege_uebernehmen`, `wich_kreise()`, `kennzahlen_landkreise(von, bis)`.
- `deploy/onoffice_auftraege.py`: liest zusätzlich PLZ und Ort der Immobilie.
- App: `LandkreiseSection.tsx` (Tabelle, Balken, „Das heißt“, Zuordnung je Kampagne mit Häkchen), `lib/marketing/kreisActions.ts`; `KennzahlenSection.tsx`/`marketing/page.tsx` (`?lk=jahr|12m`); Sprachdateien. Doku `doku-updates/2026-12-08k.json`.

## Übersetzen nur, wo nötig (08.12.2026, Branch `dev`, WICH-16)
- `TextActions.tsx`: erkennt die Sprache des Textes (häufige Wörter, Umlaute); ist der Text schon in der Sprache der Oberfläche, gibt es nur „Kopieren“. Übersetzt wird immer aus der erkannten Sprache.

## Pop-ups bleiben bis zum Schließen; Kopieren und Übersetzen in Tickets (08.12.2026, Branch `dev`, WICH-16)
- Migration **0077**: `notifications.popup_closed_at`, `notifications_popup_close(id)`.
- `api/notifications/unread`: Pop-ups = ungelesen, nicht geschlossen, letzte 3 Tage (höchstens 4); POST mit `action: "close"`.
- `NotificationToasts.tsx`: kein Verschwinden nach 20 s, keine Schleife, X schließt für immer; Ton nur für noch nicht gesehene.
- `TextActions.tsx`: „Kopieren“ und „Übersetzen“ (Browser-Übersetzer auf dem Gerät) unter Ticket-Beschreibung und Kommentaren; Sprachdateien `textActions`. Doku `doku-updates/2026-12-08j.json`.

## Englisch sofort sichtbar, bessere Übersetzung (08.12.2026, Branch `dev`, WICH-7.2, WICH-7.8)
- `ki_team_dienst.py`: Übersetzung VOR der Meldung, damit die Seite beide Sprachen auf einmal zeigt (sie lädt nach dem Schrittwechsel nicht mehr nach); Fachbegriffe (Auftrag = mandate, nicht order); bei Listen keine zusätzlichen Überschriften.
- App: `EntscheidungKarte.tsx` blendet Überschrift-Punkte („Reasons:“) aus; `RouteBox.tsx` übersetzt bekannte Angaben („aus Vorschläge aus den Zahlen“). Doku unverändert (2026-12-08i).

## KI-Ergebnisse zweisprachig, KI-Tickets lesbarer (08.12.2026, Branch `dev`, WICH-7.2, WICH-7.8)
- Migration **0076**: `it_ticket_versions.body_en`, `check_note_en`.
- `ki_team_dienst.py`: `translate_text`, `translate_fields`, `save_english` – jede Fassung/Prüfung/Empfehlung wird nach dem Schreiben übersetzt; Entscheidungen mit `inhalt.en`.
- App: `FormattedText.tsx` (Absätze, Listen, fette Überschriften); `RouteBox.tsx` (Entscheidungs-Karte, Fassungen als Text eingeklappt, interne Angaben ausgeblendet, Beschriftungen, Englisch); `EntscheidungKarte.tsx` (Englisch); Marketing-Seite (Englisch, formatiert); Sprachdateien. Doku `doku-updates/2026-12-08h.json`.

## Antons Entscheidung als Karte, Neuestes oben (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0075**: `anton_entscheidung_start` – Beschreibung in kurzen Zeilen, Zahlen zusätzlich als `route_details.werte`.
- `ki_team_dienst.py`: Aufgaben der Art „entscheidung“ (14) antworten in Feldern (`ANSWER_DECISION`), Prüfung der Form mit einem zweiten Versuch, Text-Fassung + Ergebniszeile „E1“.
- App: `EntscheidungKarte.tsx` (Freigabe-Karte im Marketing und im Ticket); `marketing/page.tsx`: alle Listen neuestes zuerst; Sprachdateien `anton.decision`. Doku `doku-updates/2026-12-08g.json`.

## Anton bereitet Kampagnen-Entscheidungen vor (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0074**: `anton_entscheidung_start(vorschlag)` – KI-Ticket Aufgabe 14 mit den Zahlen als Angaben (eine offene Entscheidung je Quelle); `de_zahl()` für deutsche Zahlen im Text.
- `ki_team_dienst.py`: Anton nutzt die Runden nur für Aufgabe 9; andere Aufgaben (14) laufen über den normalen Weg.
- `vorschlagActions.ts`: Regel `quelle_schwach` startet Anton; `VorschlaegeSection.tsx`: bei 0 Leads „noch kein Verkäufer-Lead“ statt „0,00 € je Lead“. Sprachdateien. Doku `doku-updates/2026-12-08f.json`.

## Vorschläge aus den Zahlen (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0073**: `kennzahlen_vorschlaege()` (acht Regeln, liefert nur Fakten), `kennzahlen_vorschlag_status` + `kennzahlen_vorschlag_merken` (Nicht jetzt 14 Tage, gestartet 30 Tage, Ticket gemerkt).
- App: `VorschlaegeSection.tsx` unter den Zielen (Karte je Vorschlag mit Knopf, „Warum?“, „Nicht jetzt“); `lib/marketing/vorschlagActions.ts` (Aufgabe über `it_task`, Anton über `anton_anzeigen_start`); Sprachdateien `kennzahlen.vorschlaege`.
- Doku `doku-updates/2026-12-08e.json`.

## Anton: am Ende zählen Verkäufer-Leads (08.12.2026, Branch `dev`, WICH-7.5)
- `anton_anzeigen.py`: neue Regel – jede Kategorie ist ein Schritt zum Verkäufer-Lead; Leads aus Traffic-/Bekanntheits-Anzeigen sind ein Plus, jede Änderung fragt nach mehr Verkäufer-Leads. Doku `doku-updates/2026-12-08d.json`.

## Überblick: Werbekosten je Auftrag richtig gezählt (08.12.2026, Branch `dev`, WICH-7.8)
- Migration **0072**: `kennzahlen_ueberblick` – Werbekosten je Auftrag = Meta-Ausgaben des Jahres ÷ Aufträge aus Meta-Leads des Jahres (Regel „Nur Meta“); vorher nur Kontakte mit E-Mail-Abgleich (6.038 €, zu hoch).
- `ZieleUeberblick.tsx`, Sprachdateien (`basis.metaMandates`). Doku `doku-updates/2026-12-08c.json`.

## Kennzahlen-Überblick: Ziele mit Ampel (08.12.2026, Branch `dev`, WICH-7.5)
- Migration **0071**: `kennzahlen_ziele` (sechs Ziele, Startwerte aus Niclas' Akquise-Tool), `kennzahlen_ziel_set` (Admins), `kennzahlen_ueberblick()` (Ist-Werte aus onOffice, Akquise, Meta/VibeTrack; Verkäufer-Leads je Woche, 26 Wochen).
- App: `ZieleUeberblick.tsx` oben im Reiter Kennzahlen (Ampel-Kacheln, „Ziele ändern“, Wochen-Kurve mit „Das heißt“), `lib/marketing/zielActions.ts`; Sprachdateien `kennzahlen.ziele`.
- Doku `doku-updates/2026-12-08b.json`.

## Video-Anzeigen ansehen (08.12.2026, Branch `dev`, WICH-7.5)
- Route `marketing/anzeigenvideo/[adId]` (nur Admins mit aal2): holt bei Meta einen frischen Vorschau-Link und leitet den Player dorthin; der Meta-Schlüssel bleibt auf dem Server.
- `VideoAbspielen.tsx`: Knopf „Video ansehen“, lädt den Meta-Player erst nach dem Klick; in der Anzeigen-Galerie und auf Antons Karten.
- `anton_anzeigen.py`: bei Videos steht im Datenblock „nur Titelbild“, Regel: nichts über den Film behaupten.
- Server: ffmpeg 8.0 installiert (für die Einzelbilder, sobald Meta die Videodateien freigibt). Doku `doku-updates/2026-12-08a.json`.

## Anton bewertet jede Anzeige am Ziel ihrer Kategorie (07.12.2026, Branch `dev`, WICH-7.5)
- Migration **0070**: `meta_kategorien_alle()` (Kategorie je Kampagne, bestätigt oder vorgeschlagen; nur Server); `kennzahlen_anzeigen_kategorie(kat)` (Galerie je Kategorie, Admins).
- `anton_anzeigen.py`: `GROUP_ORDER`/`GROUPS` = Kategorien (Verkäufer-Leads zuerst) mit eigener Regel; `select_ads` ordnet je Kategorie, rechnet CPM, Kosten je Klick, Conversions und Vergleiche gegen den Kategorie-Durchschnitt; Datenblock mit CPM-Grenze 20 € bei Haus-Werbung; Regel „Leistung zuerst, gemessen am Ziel der Kategorie“.
- `ki_team_dienst.py`: Runden je Kategorie; Fortschritt nennt die Kategorie.
- App: `AntonPunkte.tsx` Gruppen = Kategorien, Kacheln nach Messgröße; `KennzahlenSection.tsx` Galerie mit Kategorie-Auswahl (`?kat=`), `marketing/page.tsx` reicht `kat` weiter; Sprachdateien.
- Doku `doku-updates/2026-12-07j.json`.

## Werbe-Kategorien mit eigenem Ziel (07.12.2026, Branch `dev`, WICH-7.5)
- Migration **0069**: `meta_kampagnen_kategorie` (eine Kategorie je Kampagne); `meta_kategorie_vorschlag(name)`; `meta_kategorie_set`, `meta_kategorie_vorschlaege_uebernehmen` (Admins); `kennzahlen_kategorien(tage)` – Summen je Kategorie und je Kampagne (90 Tage).
- App: `KategorienSection.tsx` im Reiter Kennzahlen (Karte je Kategorie mit eigener Messgröße, CPM-Grenze 20 € bei Haus-Werbung rot, Zuordnung je Kampagne mit Vorschlag); `lib/marketing/kategorieActions.ts`; Sprachdateien `kennzahlen.kategorien`.
- Doku `doku-updates/2026-12-07i.json`.

## Trichter: letzter Schritt ehrlich (07.12.2026, Branch `dev`, WICH-7.5)
- Migration **0068**: `kennzahlen_auftraege` – Hinweis zählt nur verkaufte Objekte ohne „Auftrag von“ (vorher auch Absagen und archivierte Bewertungen: 299).
- `TrichterSection.tsx`: Pfeil Auftrag → Verkauft zeigt „noch offen oder ohne Verkauf“ (Link zum onOffice-Kasten) statt „steigen aus“; dieser Schritt ist nie der „größte Verlust“.
- Sprachdateien `lastOpen`, `lastHint`, `withoutDate`; Doku `doku-updates/2026-12-07h.json`.

## Was aus den Aufträgen wurde (07.12.2026, Branch `dev`, WICH-7.5)
- Migration **0067**: Tabelle `onoffice_auftraege` (Status, „Auftrag von“, Notartermin, Preise, Provision; nur über Funktion lesbar); `onoffice_auftrag_gruppe()` (Regel an einer Stelle); `kennzahlen_auftraege(von, bis)` (vier Gruppen, nicht zugeordnete Status, Median Auftrag → Notar, Objekte ohne „Auftrag von“).
- `deploy/onoffice_auftraege.py` (neu, Python, nur lesend): liest alle Objekte aus onOffice, speichert die Felder, entfernt gelöschte; `--probe` zeigt nur Zählungen; `--onoffice-env` liest nur die ONOFFICE_-Zeilen aus der prod-.env (dev hat bewusst keine onOffice-Schlüssel). Nachts 04:50.
- App: `AuftragsErgebnis.tsx` unter der Trichter-Kette (Balken, vier Kästen, Abschlussquote, offener Wert, Dauer); Sprachdateien `kennzahlen.trichter.ergebnis`.
- Doku `doku-updates/2026-12-07g.json` (inkl. WICH-18 im Entscheidungslog).

## Antons Lauf robust (07.12.2026, Branch `dev`)
- `anton_anzeigen.py`: `clean()` behält gültige Bewertungen der Runde, meldet fehlende und verworfene; Regel für fehlende Anzeigen beim zweiten Versuch.
- `ki_team_dienst.py`: je Runde höchstens 2 Versuche (Zahlenprüfung + fehlende Anzeigen zusammen); unlesbare oder abgeschnittene Antwort → zweiter Versuch; Runde ohne gültige Antwort wird übersprungen statt den Lauf abzubrechen.
- Doku `doku-updates/2026-12-07f.json`.

## KI-Fortschritt im Protokoll, Antons Auswahl (07.12.2026, Branch `dev`)
- Migration **0066**: Art `progress` in `ai_agent_actions`; `ki_fortschritt_get(ticket)`; `anton_anzeigen_start(p_umfang)` mit laufend / aktiv / alle_90 (in `route_details.umfang`).
- `anton_anzeigen.py`: `SCOPES`, `spent_since` (Tageszahlen seitenweise), Auswahl je Umfang; Text nennt die Auswahl.
- `ki_team_dienst.py`: `progress()` – Übernahme, Runden, Zahlenprüfung, Fehler, Fertig mit Dauer/Tokens/Kosten (DE + EN); Montag mit „laufend“.
- App: drei Start-Knöpfe (Kennzahlen), Fortschritt im KI-Protokoll (`AgentLog`) und live im Ticket (`RouteBox`), Deutsch-Hinweis unter dem Textfeld.
- Doku `doku-updates/2026-12-07e.json`.

## Antons Fassungen als Karten, Übersicht, Englisch (07.12.2026, Branch `dev`)
- `anton_anzeigen.py`: `translate_messages` / `apply_translation`; Punkte mit `en` und `runde_zusammenfassung_en`.
- `ki_team_dienst.py`: nach jeder Runde englische Fassung (Fehler → bleibt deutsch, Kosten werden gezählt).
- `AntonPunkte.tsx`: alle Fassungen als aufklappbare Blöcke, neueste offen, Farbzählung, Text zum Kopieren je Fassung, Englisch bei EN. `RouteBox.tsx`: Fassungsliste bei Aufgabe 9 ersetzt durch Hinweis.
- `AntonUebersicht.tsx` (neu) auf `/marketing`: Farb-Übersicht statt Text.
- Doku `doku-updates/2026-12-07d.json`.

## Anton bewertet alle Anzeigen mit Ausgaben (07.12.2026, Branch `dev`)
- `anton_anzeigen.py`: keine Begrenzung auf 6 + 4 mehr; alle Anzeigen mit Ausgaben > 0 in 90 Tagen; `BATCH = 6`.
- `ki_team_dienst.py`: `anton_rounds` (Gruppen in Runden zu je 6), `touch_claim` nach jeder Runde (Lauf kann länger als 10 Minuten dauern).
- Sprachdateien, `AntonPunkte.tsx`: Kopfzeile „X von Y Anzeigen – alle mit Ausgaben“.
- Doku `doku-updates/2026-12-07c.json`.

## Antons Bewertung farbig und lesbar, Summen je Runde (07.12.2026, Branch `dev`)
- `anton_anzeigen.py`: Summe je Runde im Datenblock (aus den aktuellen Daten); Punkte enthalten Runden-Zusammenfassung, Zahlenprüfung, Anzahl aller Anzeigen; Text nennt „X von Y Anzeigen“.
- `ki_team_dienst.py`: gibt Zahlenprüfung je Runde und Durchschnitt an die Punkte weiter.
- `AntonPunkte.tsx`: Karten mit farbigem Urteil, Zahlen-Kacheln, Änderung/Hinweis hervorgehoben, Legende, Rückmeldung je Karte. `RouteBox.tsx`: Text bei Aufgabe 9 eingeklappt.
- Doku `doku-updates/2026-12-07b.json`.

## Anton in zwei Runden, Leistung zuerst (07.12.2026, Branch `dev`)
- `anton_anzeigen.py`: Gruppen „mit_lead“ / „ohne_lead“, Regel „Leistung zuerst“, Feld `hinweis`, Urteil `einschalten`; Bericht nach Gruppen.
- `ki_team_dienst.py`: `prepare_anton` lädt einmal, `anton_messages` je Runde; Zahlenprüfung je Runde; abgeschnittene Antworten: Anfang und Ende ins Server-Protokoll.
- `AntonPunkte.tsx` + Sprachdateien: Feld „Hinweis“, Urteil „Wieder einschalten“.
- Doku `doku-updates/2026-12-07a.json` (u. a. Fassung 6 als Vorlage).

## Trichter als Kette, Zielrechner eingeklappt (04.12.2026, Branch `dev`)
- `TrichterSection`: Kästen mit Pfeilen („kommen weiter“ / „steigen aus“), Meta-Kosten klar benannt („pro Termin“ usw.), Erklärung in Sätzen, größter Verlust mit Rolle; Zielrechner als aufklappbarer Bereich.
- Doku `doku-updates/2026-12-04k.json`.

## Anton: Antwort nicht mehr abgeschnitten (04.12.2026, Branch `dev`)
- `ki_team_dienst.py`: Anton bis 16.000 Tokens; bei Abbruch neuer Versuch mit 5 Anzeigen; Kosten abgeschnittener Antworten werden protokolliert (vorher 0 €).
- `anton_anzeigen.py`: Felder kurz halten (je höchstens 2 Sätze).
- Doku `doku-updates/2026-12-04j.json`.

## Trichter „Alle Quellen / Nur Meta“ mit Zielrechner (04.12.2026, Branch `dev`)
- Migration **0065**: `acq_meta_art(kontakt)` (Suchauftrag = sicher; Erstgespräch/Anruf nur mit E-Mail-Abgleich oder Herkunft Facebook/Instagram), `kennzahlen_trichter(von, bis, nur_meta)` (Schritte aufeinander aufbauend, Quellen, Gründe ohne Auftrag, Meta-Ausgaben, Quartale); Indizes für den Abgleich.
- App: `TrichterSection` im Kennzahlen-Reiter (Umschalter, Zeiträume, Balken je Schritt mit Rolle und Quote, Kosten je Schritt, Zielrechner, Meta je Quartal).
- Doku (`doku-updates/2026-12-04i.json`): Neu in Wich Intern, Entscheidungslog.

## Schreibweise „Akquise“ (04.12.2026, Branch `dev`)
- Alle sichtbaren Texte (Kennzahlen-Reiter, Doku) heißen jetzt „Akquise“ wie die App. Technische Namen (`acq_*`, `acquiza_import.py`) bleiben; Hinweis im Skript.
- Doku (`doku-updates/2026-12-04h.json`): Entscheidungslog inkl. Plan Meta-Trichter, Neu in Wich Intern.

## Anton bewertet Anzeigen und lernt aus Rückmeldungen (04.12.2026, Branch `dev`)
- Migration **0064**: `ki_ergebnis_punkte` (Bewertung je Anzeige), `ki_feedback` (richtig/teilweise/falsch, Grund, Korrektur), `ki_lehren` (Vorschlag → aktiv/aus durch Admin); Funktionen `ki_feedback_set`, `ki_lehre_set`, `ki_lehre_neu`, `ki_punkte_get`, `ki_lernen_get`, `anton_anzeigen_start` (Knopf oder Montag, eine offene Bewertung zur Zeit); Anton in `ki_assistant_settings` (aus).
- `deploy/anton_anzeigen.py` (neu): Auswahl (6 mit den meisten Verkäufer-Leads + 4 mit den höchsten Ausgaben ohne Verkäufer-Lead, letzte 90 Tage), Datenblock mit fertigen Vergleichen, Bilder aus `meta-anzeigen`, aktive Lehren + bestätigte Beispiele, Zahlenprüfung (eine Rückgabe an Anton, danach Hinweis für die Freigabe).
- `deploy/ki_team_dienst.py`: Anton aktiv für Aufgabe 9; `--anton-woche` für den Montagslauf; `--zeigen` zeigt Antons Auftrag ohne Bilddaten.
- App: Knopf „Anton: Anzeigen bewerten“ (Kennzahlen), Rückmeldung je Anzeige im Ticket (`AntonPunkte`), Reiter „Anton lernt“ (`AntonTraining`).
- Doku (`doku-updates/2026-12-04g.json`): Neu in Wich Intern, Entscheidungslog; SERVER-SETUP: Cron-Zeile Montag.

## Anzeigenbilder in den Kennzahlen (04.12.2026, Branch `dev`)
- Migration **0063**: `meta_ads` + `format`, `bilder_anzahl`, `cta`, `bild_pfad`, `bild_quelle`, `bild_geladen_am`; privater Speicher `meta-anzeigen` (nur Bilder, 5 MB, lesen nur Admins mit Authenticator-Code); `kennzahlen_anzeigen` und `kennzahlen_get` liefern Bildfelder, Link und Knopf.
- `kennzahlen_meta.py`: Bild je Anzeige (Bild, Video-Titelbild, erste Karussellkarte, erstes Bild dynamischer Anzeigen) wird einmal geladen und im Speicher abgelegt; nur neue oder geänderte Bilder. Neue Schalter `--nur-bilder`, `--ohne-bilder`. Fehler bei Bildern stoppen die Zahlen nie.
- Neue Route `/marketing/anzeigenbild/<datei>` (liest mit dem Login des Besuchers).
- Kennzahlen-Reiter: Anzeigen als Karte mit Bild, Überschrift, vollem Text, Knopf und Zielseite.
- Doku (`doku-updates/2026-12-04f.json`): Neu in Wich Intern, Entscheidungslog.

## OFI aus den Kennzahlen entfernt (04.12.2026, Branch `dev`)
- Migration **0062**: Funktion `ist_ofi(text)` (Wort „OFI“ allein, Groß/klein egal); neue VibeTrack-Gruppe `fremd` (zählt nirgends), „OFI Ankaufsanfrage“ dorthin; vorhandene OFI-Zeilen gelöscht (VibeTrack-Conversions, Meta-Anzeigen und Tageszeilen, Acquiza-Kontakte mit allem, was daran hängt). Meldet die Anzahl als NOTICE.
- `kennzahlen_meta.py`, `kennzahlen_vibetrack.py`, `acquiza_import.py`: gleiche Regel, OFI wird nicht mehr gespeichert.
- Doku (`doku-updates/2026-12-04e.json`): Neu in Wich Intern, Entscheidungslog (OFI; Acquiza ohne Live-Zugang vorerst).

## Kennzahlen ohne Bewerbungen (04.12.2026, Branch `dev`)
- Kennzahlen-Reiter: Kachel, Monats- und Kampagnenspalte „Bewerbungen“ entfernt (Recruiting ist kein Marketing); Daten bleiben in der Datenbank. Kacheln jetzt 4. Keine Migration.
- Doku (`doku-updates/2026-12-04d.json`): Entscheidungslog.

## Acquiza: von der Anfrage zum Verkauf, Rendite je Kampagne (04.12.2026, Branch `dev`)
- Migration **0061**: Tabellen `acq_kontakte`, `acq_objekte`, `acq_termine`, `acq_verkaeufe`, `acq_herkunft`, `acq_kampagne_quelle`, `acq_importe` (keine Personendaten; E-Mail nur als Fingerabdruck wie VibeTrack; PLZ nur 3 Ziffern); Ansichten `kennzahlen_acq_quellen` (Trichter je Quelle) und `kennzahlen_acq_kampagnen` (Abgleich über Fingerabdruck → Meta-Kampagne, Kosten je Auftrag, Rendite); `kennzahlen_get` liefert zusätzlich `acq_quellen`, `acq_kampagnen`, `acq_abgleich`.
- `deploy/acquiza_import.py --datei <export.json.gz> [--probe]`: liest Acquiza-Export, ersetzt den letzten Stand. Lokal mit dem echten Export geprüft (444 Kontakte, 422 mit E-Mail, 32 verknüpfte Verkäufe).
- Kennzahlen-Reiter: Abschnitte „Von der Anfrage zum Verkauf“ und „Rendite je Meta-Kampagne“ mit Abgleich-Quote.
- Doku (`doku-updates/2026-12-04c.json`): Entscheidungslog.

## VibeTrack-Gruppen korrigiert (04.12.2026, Branch `dev`)
- Migration **0060**: „Lead - Suchauftrag“ und „Lead - Investor“ in Gruppe `verkaeufer` (Acquiza-Export zeigt: Eigentümer). Kennzahlen-Reiter rechnet sofort neu.
- Doku (`doku-updates/2026-12-04b.json`): Entscheidungslog.

## Marketing-Dashboard: Reiter „KI bei der Arbeit“, Kacheln über volle Monate (04.12.2026, Branch `dev`)
- Reiter „KI-Team“ heißt jetzt „KI bei der Arbeit“ / „AI at work“ (Verwechslung mit dem Menüpunkt KI-Team). Kacheln der Kennzahlen: letzte 3 **volle** Monate, laufender Monat ausgelassen. Spalten heißen jetzt „Kosten je Verkäufer-Lead“, „Kosten je Käufer-Lead“, „Verkäufer-Leads“, „Käufer-Leads“ (Wunsch Caleb). Keine Migration.

## Kennzahlen als Reiter im Marketing-Dashboard (04.12.2026, Branch `dev`)
- Migration **0059**: `kennzahlen_get(p_sort)` (security definer, prüft Admin einmal, liefert Monat/Kampagnen/Anzeigen/Datenstand als JSON); Ansichten wieder mit Rechten des Eigentümers und nicht mehr direkt für angemeldete Nutzer lesbar; Tabellen-Regeln mit `(select is_admin())` statt Prüfung je Zeile. Ursache des Fehlers „konnten nicht geladen werden“: Admin-Prüfung je Zeile (~56.000) über das Zeitlimit.
- `/marketing`: Reiter „KI-Team“ und „Kennzahlen“ (nur Admins, `?tab=kennzahlen&sort=…`); Inhalt in `components/marketing/KennzahlenSection.tsx`, Fehlermeldung zeigt den Grund. `/kennzahlen` leitet dorthin weiter; eigener Menüpunkt entfernt.

## Kennzahlen-Seite (04.12.2026, Branch `dev`)
- Neue Seite `/kennzahlen` (nur Admins, Menüpunkt „Kennzahlen“ mit Symbol TrendingUp): Kacheln letzte 3 Monate vs. 3 Monate davor, Tabelle je Monat (mit Hinweis zur groben Rechnung), je Kampagne (Top 20, sortierbar `?sort=ausgaben|verkaeufer|kosten`), Top 15 Anzeigen mit Verkäufer-Anfragen samt Anzeigentext; Datenstand Meta/VibeTrack. Daten aus den Ansichten von 0058. Keine Migration.
- Texte `kennzahlen.*` und `shell.nav.kennzahlen` (de/en). Kommentare auf Englisch.
- Doku (`doku-updates/2026-12-04a.json`): Neu in Wich Intern, Entscheidungslog.

## Kennzahlen für Anton – Schritt 4: Kosten je Lead (03.12.2026, Branch `dev`)
- Migration **0058**: Ansichten `kennzahlen_monat`, `kennzahlen_kampagnen`, `kennzahlen_anzeigen` (+ Hilfsansicht `kennzahlen_vt_ziele`): Meta-Ausgaben mit VibeTrack-Zielereignissen je Gruppe verknüpft über die Meta-IDs aus VibeTrack; Kosten je Verkäufer-Lead, Käufer-Lead, Bewerbung; je Anzeige mit Überschrift und Text. `security_invoker` = nur Admins. Keine Doku-Änderung für Nutzer (noch keine Seite).

## Kennzahlen für Anton – Schritt 3: VibeTrack-Leads täglich (03.12.2026, Branch `dev`)
- Migration **0057**: `vibetrack_triggers` (14 Ereignisse mit Gruppe verkaeufer/kaeufer/recruiting/seitenbesuch/sonstiges und `ist_ziel`; der Abruf überschreibt Gruppen nie) und `vibetrack_conversions` (Zeit, Ereignis, UTM, Meta-Kampagne/-Anzeigengruppe/-Anzeige aus `vt.*`, First Touch, Seiten ohne Parameter, E-Mail-Fingerabdruck; keine Kontaktdaten). Lesen nur Admins.
- `deploy/kennzahlen_vibetrack.py`: ohne Schalter = neueste 7 Tage (nachts), `--alle` = gesamte Historie, `--probe` wie bisher. Neue `.env`-Zeile `VIBETRACK_HASH_SALT`, crontab dev 04:35 (SERVER-SETUP).
- Doku (`doku-updates/2026-12-03f.json`): Entscheidungslog (Gruppen, keine Kontaktdaten).

## Kennzahlen für Anton – VibeTrack Verbindungstest (03.12.2026, Branch `dev`)
- `deploy/kennzahlen_vibetrack.py --probe`: prüft den Schlüssel (findet die Anmeldeart selbst), zeigt Projekte und Ereignisnamen, Anzahl und Feldnamen der Online- und Offline-Conversions – nie Werte wie Namen oder E-Mails. Keine Migration.
- Meta-Abruf (`kennzahlen_meta.py`): genauere Fehlermeldungen, Anzeigen ohne Statusfilter als Rückfall. Erster Lauf: 757 Anzeigen, 19.456 Tageszeilen, 106.309 € Ausgaben, 468 Leads seit 14.12.2025.

## Kennzahlen für Anton – Schritt 2: Meta-Abruf täglich (03.12.2026, Branch `dev`)
- Migration **0056**: `meta_ads` (Anzeige mit Namen, Kampagne, Status, Überschrift, Text, Zielseite) und `meta_ads_daily` (je Tag und Anzeige: Ausgaben, Impressionen, Reichweite, Klicks, Link-Klicks, Zielseitenaufrufe, Leads, alle Aktionen als JSON); lesen nur Admins, schreiben nur der Server-Job.
- `deploy/kennzahlen_meta.py`: ohne Schalter = letzte 28 Tage + alle Anzeigen (nachts); `--seit JJJJ-MM-TT` = Historie Monat für Monat; `--probe` wie bisher. Wartet bei Meta-Drosselung. Neue crontab-Zeile dev 04:20 (SERVER-SETUP).
- Doku (`doku-updates/2026-12-03e.json`): Entscheidungslog (Meta für Anzeigen, VibeTrack für Leads).

## Kennzahlen für Anton – Schritt 1: Verbindungstest Meta (03.12.2026, Branch `dev`)
- `deploy/kennzahlen_meta.py --probe`: prüft Token und Werbekonto, zeigt nur Summen (Ausgaben, Klicks, Aktionen je Typ, Kosten je Lead), Anzahl Kampagnen. Nur Standardbibliothek, Token im Header statt in der URL. Keine Migration.
- Doku (`doku-updates/2026-12-03d.json`): Entscheidungslog (WICH-7.5, kein fester Livegang-Termin).

## Ton bei Benachrichtigungen – WICH-16.4 vorgezogen (03.12.2026, Branch `dev`)
- `lib/notify/sound.ts`: kurzer Zwei-Ton (Web Audio, keine Datei), an/aus je Browser (`localStorage` „wich-sound“, Standard an), Freischalten nach dem ersten Klick (Browser-Regel).
- `NotificationToasts`: Ton bei neuen Benachrichtigungen (einmal je Abfrage), Lautsprecher-Knopf im Pop-up; `SoundToggle` auch auf `/benachrichtigungen` mit Hinweis. Texte `notifications.soundOn/soundOff/soundHint`. Kommentare auf Englisch. Keine Migration.
- Doku (`doku-updates/2026-12-03c.json`): Neu in Wich Intern, Entscheidungslog.

## Ticketnummern nie doppelt (03.12.2026, Branch `dev`)
- Migration **0055**: `it_ticket_counters` (je Serie) und `it_ticket_sub_counters` (je Haupt-Ticket), nur steigend; `it_next_number()`; `it_tickets_number()` und `it_move_to_bug()` nutzen die Zähler. Vorher kam die Nummer des neuesten Tickets nach dem endgültigen Löschen (0047) wieder. Keine Änderung an den Seiten.
- Doku (`doku-updates/2026-12-03b.json`): Neu in Wich Intern, Entscheidungslog (inkl. Nachtkopie pausiert bis 18.12.).

## Wiki-Übersetzung: Links, Überschriften, Vorlagen (03.12.2026, Branch `dev`)
- `deploy/wiki_uebersetzen.py` 1.1: Prompt übersetzt Linktexte (Ziel bleibt), Überschriften, Tabellen und Vorlagen; Glossar der englischen Seitentitel (`page_translations` + `pages`) im Prompt; `--alle` markiert alle englischen Seiten als veraltet und übersetzt neu; Sperrdatei in `/tmp`, damit Cron und Handlauf nicht gleichzeitig laufen. Kommentare auf Englisch. Keine Migration.
- `deploy/dev-auffrischen.mjs`: leert in wich-dev nur Tabellen, die aus wich-prod ersetzt werden; Tabellen, die es in prod noch nicht gibt (z. B. `page_translations`), bleiben erhalten. Kommentare auf Englisch.
- Doku (`doku-updates/2026-12-03a.json`): Neu in Wich Intern, Entscheidungslog (Code-Kommentare auf Englisch; Übersetzung der Links; Nachtkopie).

## Marketing-Dashboard: Antworten als Karten, größere Pop-ups (02.12.2026, Branch `dev`)
- `/marketing`: „Wartet auf deine Antwort“ als eigene Karten (Frage, letzte Fassung, Antwortfeld bzw. neue Fassung) – Antwort direkt im Dashboard, Rücksprung `#antworten`. Ticketnummer als lesbarer Knopf „AUF-x“ zum Ticket.
- `NotificationToasts`: breite Leiste unten über die Seitenbreite, größere Schrift, Knopf „Öffnen“ (`notifications.open`).
- `routeActions.run()`: Feld `anchor` (`freigaben` / `antworten`). Keine Migration.
- Doku (`doku-updates/2026-12-02f.json`): KI-Team, Neu in Wich Intern, Entscheidungslog.

## Marketing-Dashboard und Pop-up-Benachrichtigungen (02.12.2026, Branch `dev`)
- Migration **0054**: `notifications_mark_one`; `ki_route_stats` über die letzten 20 freigegebenen Tickets je Aufgabe.
- `/marketing` (Menü „Marketing“): Freigaben mit Ergebnis, Paulas Urteil, Freigeben / Ändern lassen (auch Handy); umzusetzen (Knopf „Umgesetzt“), wartet auf Antwort, KI-Team arbeitet (live), zuletzt erledigt, Quote. Admins: „Alle Freigaben zeigen“. Aktionen kehren mit `back=marketing` zurück.
- Pop-ups `components/shell/NotificationToasts.tsx` (alle 15 Sekunden, Klick öffnet Ziel und markiert gelesen) ersetzen `LiveRefresh.tsx`; `lib/notify/link.ts` gemeinsam für Seite und Pop-ups; „Bitte freigeben“ → `/marketing#freigaben`.
- Doku (`doku-updates/2026-12-02e.json`): KI-Team, Neu in Wich Intern, Entscheidungslog (Freigabe Konzept 7.3 durch Niclas).

## Live-Ansicht und Links der KI-Team-Benachrichtigungen (02.12.2026, Branch `dev`)
- Benachrichtigungen `route_*` (Bitte freigeben, Rückfrage, Wissen fehlt, Bitte umsetzen) öffnen das Ticket statt `/wiki/vorschlaege`.
- `RouteAutoRefresh`: Solange Theo oder Paula dran ist, zeigt der Weg „… arbeitet gerade“ und die Ticket-Seite aktualisiert sich alle 5 Sekunden (höchstens 15 Minuten, nur sichtbarer Tab).
- `LiveRefresh` + `GET /api/notifications/unread`: Glocke fragt alle 30 Sekunden; neue Benachrichtigung → Seite wird neu aufgebaut.
- Python-Dienst: Antwortgrenze 8000, abgeschnittene Antworten erkannt, Formvorgabe am Ende, Theos reiner Text als Entwurf, Fachwissen zuerst und vollständig, `--ticket` erklärt den Grund.

## WICH-7.4 KI-Team-Dienst in Python (02.12.2026, Branch `dev`)
- Migration **0053**: Schalter für Team und Assistenten (alles aus), Monatsbudget 20 €, `ki_runs` mit echten Kosten, Beanspruchen von Aufgaben, Fehlerpause, Admin-Funktionen.
- **Python:** `deploy/ki_team_dienst.py` (nur Standardbibliothek) – Theo schreibt, Paula prüft; Wissen aus dem Wiki; Antwort als eine der vier Meldungen; `--probe`, `--zeigen`, `--ticket`.
- Seite `/ki-team/steuerung` (Ein/Aus, Budget, Kosten, letzte Läufe), Link auf `/ki-team`; Hinweis im Test-Kasten angepasst. Texte de/en.
- `SERVER-SETUP.md`: crontab-Zeile (jede Minute, mit `flock`).
- Doku (`doku-updates/2026-12-02d.json`): KI-Team, Server und Domain, Neu in Wich Intern, Entscheidungslog, Ticketsystem (technisch).

## Kommentare löschen; Tickets löschen wieder nur Admins (02.12.2026, Branch `dev`)
- Migration **0052**: `it_delete` wieder nur Admins; `it_ticket_comments.deleted_at` / `deleted_by`; `it_comment_delete` (wer das Ticket bearbeiten darf) leert Text, Verlaufsauszug und Datei-Einträge und gibt die Dateipfade zurück; Verlaufsart `comment_deleted`.
- `deleteCommentForm` löscht danach die Dateien im Speicher (geheimer Schlüssel, erst nach der Rechteprüfung der Datenbank). Ticket-Seite: „Kommentar löschen“ mit zweitem Klick zur Bestätigung, Platzhalter „Kommentar gelöscht von … · Datum“; „Ticket löschen“ wieder nur für Admins. Texte de/en.
- Doku (`doku-updates/2026-12-02c.json`): Aufgaben und Tickets, Neu in Wich Intern, Entscheidungslog, Ticketsystem (technisch).

## Wich Intern auf Englisch mit Wiki (02.12.2026, Branch `dev`)
- Migration **0051**: `page_translations`, `page_source_hash`, `wiki_translation_todo` / `wiki_translation_save` (nur `service_role`; nie vertrauliche Bereiche, nur Veröffentlichtes; veraltete Übersetzung bei geänderter Seite).
- **Python:** `deploy/wiki_uebersetzen.py` (nur Standardbibliothek) übersetzt über OpenRouter EU, alle 15 Minuten per crontab (prod und dev). `--probe` zeigt nur, was dran wäre.
- Wiki-Seite auf Englisch: Übersetzung mit Hinweis „Verbindlich ist die deutsche Fassung“ und Link zur deutschen Fassung (`?original=1`); englische Titel im Menü und in den Brotkrumen (`lib/wiki/translation.ts`).
- Ticket-Seite auf Englisch: Hinweis „Tickets und Kommentare bleiben auf Deutsch“. `GermanHint` unter allen Schreibfeldern, wenn die App nicht auf Deutsch läuft.
- `dev-auffrischen.mjs` kopiert `page_translations` mit (sonst würde wich-dev jede Nacht alles neu übersetzen). `SERVER-SETUP.md`: crontab-Zeilen.
- Doku (`doku-updates/2026-12-02b.json`): Server und Domain, Neu in Wich Intern, Entscheidungslog, Ticketsystem (technisch).

## Protokoll aller KI-Assistenten (02.12.2026, Branch `dev`)
- Migration **0050**: `ai_agent_actions_all(p_agent, p_days, p_limit)` – nur Admins mit Authenticator, nur Taten.
- Seite `/ki-team/protokoll` (Filter Assistent, 7/30/90 Tage), Link auf `/ki-team`; Protokoll auf jeder Marketing-Karte; gemeinsame Liste `components/agents/AgentLog.tsx` (Meldungen auf dem Weg als „Theo (KI) meldet: fertig“ mit Schritt). Texte de/en.
- Doku (`doku-updates/2026-12-02.json`): KI-Team, Neu in Wich Intern, Ticketsystem (technisch).

## WICH-7.3 Der Weg einer Aufgabe (01.12.2026, Branch `dev`, vor Freigabe des Konzepts durch Niclas)
- Migration **0049**: Weg-Spalten an `it_tickets`, `it_ticket_versions`, Status-Wächter, `ki_task_start`, `ki_route_report` (vier Meldungen), `ki_route_answer` / `submit` / `approve` / `change` / `done` / `set_approver`, `ki_route_stats`; neue Arten in Verlauf und Benachrichtigungen.
- App: `lib/ki-team/route.ts` (startbare Aufgaben 1, 4, 5 und ihre Angaben), `routeActions.ts`, `routeStats.ts`; Startseite `/ki-team/marketing/starten`; `RouteBox` auf der Ticket-Seite (Weg mit Namen, Rückfragen, Fassungen mit Paulas Urteil, Freigeben / Ändern lassen, Umsetzen, Vertretung, Test-Meldungen für Admins); „Starten“ und Erstfreigabe-Quote in den Aufgabenlisten; Tab „Prüfen“ mit Freigaben; Texte de/en.
- Fix: Verlauf zeigt die Schritte des Wegs richtig („Weg: jetzt KI arbeitet“, Fassungen, Meldungen als „Theo (KI) meldet …“) statt „hat die Beschreibung geändert“.
- `deploy/dev-auffrischen.mjs`: Angaben und Rückfragen anonymisiert, Fassungen nicht kopiert.
- Doku (`doku-updates/2026-12-01e.json`): KI-Team, Neu in Wich Intern, Entscheidungslog, Ticketsystem (technisch).

## Dateien in Kommentaren (01.12.2026, Branch `dev`)
- Migration **0048**: `it_ticket_files.comment_id`; `it_comment(…, p_files)` – Kommentar ohne Text, wenn Dateien folgen, gibt die ID zurück; `it_add_file(…, p_comment)` – nur eigener, frischer Kommentar desselben Tickets.
- `CommentBox` lädt die Dateien zum neuen Kommentar hoch; Ticket-Seite zeigt sie im Kommentar (`FileList`), oben nur Dateien ohne Kommentar.
- Doku (`doku-updates/2026-12-01d.json`): Aufgaben und Tickets, Ticketsystem (technisch), Neu in Wich Intern, Entscheidungslog.

## Tickets löschen und Office-Anhänge (01.12.2026, Branch `dev`)
- Migration **0047**: `it_delete` für alle mit `ticket_can_manage` (nicht mehr nur Admins); `it_restore` auch für die Person, die gelöscht hat; `it_purge_due_ids` / `it_purge_files` / `it_purge` (nur `service_role`) entfernen Tickets 30 Tage nach dem Löschen endgültig. Bucket `ticket-files`: 25 MB, zusätzlich docx, doc, xlsx, xls, pptx.
- `/api/cron` Schritt 4: erst Dateien im Speicher löschen, dann Tickets. „Rückgängig“ direkt nach dem Löschen (`/aufgaben`), Papierkorb zeigt „endgültig weg am …“. Ticket-Seite: Löschen für alle, die bearbeiten dürfen.
- Anhänge: `fileType()` erkennt Office-Dateien auch an der Endung; Download-Route liefert Office-Dateien mit Originalnamen als Download. Texte de/en.
- Doku (`doku-updates/2026-12-01c.json`): Aufgaben und Tickets, Ticketsystem (technisch), Neu in Wich Intern, Entscheidungslog.

## Fehler-Tickets ohne Pflicht-Lösung (01.12.2026, Branch `dev`)
- Migration **0046**: `it_update` verlangt die Lösung beim Schließen wieder nur bei IT. Bei BUG Erinnerung im Lösungs-Feld, wenn erledigt und leer. Texte de/en, Doku: Aufgaben und Tickets, Ticketsystem (technisch), Neu in Wich Intern, Entscheidungslog.

## Rückmeldungen Niclas: Karten (BUG-4) und Rückfragen im Chat (01.12.2026, Branch `dev`)
- **Karten:** Hugo Nr. 64 von der Karte übernommen (111 Aufgaben), Greta Nr. 67 „ruht“ mit Grund und eigenem Zähler, `/ki-team/marketing` leitet zur Übersicht, „Agent“ aus Oberfläche und Systemanweisungen entfernt.
- **Chat:** immer nur eine Rückfrage pro Nachricht; Lena fragt nach der Prüfer:in; Antwort-Knöpfe (`<auswahl>`, `parseChoices`, ChatWidget).
- Doku: KI-Team, Aufgaben und Tickets (Rückmeldungen aus der Testversion), Neu in Wich Intern, KI-Chat (technisch), Entscheidungslog; „KI-Agent“ → „KI-Assistent“ auf den Wiki-Seiten für alle.

## BUG-1 bis BUG-3 und Fehler-Tickets unter „Für mich“ (01.12.2026, Branch `dev`)
- **BUG-1:** Menüpunkt, Überschrift und Adresse „KI-Team“ (`/ki-team`), alte Adresse `/ki-agenten/…` leitet dauerhaft weiter.
- **BUG-2, BUG-3:** Aufgaben 56–111 als „später“ (eingeklappt, nur Name), Zähler „bereit · später“, kein „Fachwissen fehlt“ und keine alten Beschreibungen mehr; Namen und Bereiche mit „und“ statt „&“ (Generator, Englisch).
- **Fehler-Tickets** stehen bei der verantwortlichen Person unter „Aufgaben & Tickets → Für mich“ (und beim Melder unter „Von mir“); Zähler auf dem Dashboard zählt sie mit.
- Doku: KI-Team (Wiki-Seite umbenannt), Neu in Wich Intern, Aufgaben und Tickets, KI-Chat (technisch), Entscheidungslog, README.

## KI-Team Marketing (01.12.2026, Branch `dev`)
- **WICH-7.2:** 7 Karten und 110 Aufgaben als Daten (`lib/ki-team/marketing.ts`, erzeugt mit `web/scripts/ki-team-marketing.py`), Abschnitt auf KI-Agenten, Karte je KI-Assistent (`/ki-agenten/marketing/<id>`), „Aufgaben im Marketing“ mit Filter. Platzhalter-Porträts. `web/scripts/ki-wissen-wiki.py` (Generator für WICH-7.1) ins Repo. Englische Fassung der Karten und Aufgaben (`lib/ki-team/marketing.en.ts`, `local.ts`). Doku: KI-Agenten, Neu in Wich Intern, KI-Chat (technisch), Entscheidungslog.

## Hotfix-Weg (01.12.2026)
- README, SERVER-SETUP und Wiki „Server und Domain“: Hotfix-Branch `hotfix/<ticket>`, danach `main` in `dev`; Schritt „Doku-Update“ korrigiert (läuft automatisch über `update.sh`). Entscheidungslog (`doku-updates/2026-12-01b.json`).

## Fehler-Tickets (01.12.2026, live per Hotfix)
- **Neue Serie BUG-x** (Migration **0045**): `it_bug`, Sichtbarkeit nur Beteiligte + Admins, sonst wie IT (Admins ändern, Lösung beim Schließen, Benachrichtigung). `it_move_to_bug` verschiebt vorhandene Tickets (alte Nummer in `old_key`, Weiterleitung, Commits). Nummernvergabe zählt verschobene Nummern mit.
- **„Fehler melden“** unten im Menü (nimmt die Seite mit), Formular `BugForm` auf `/tickets?art=fehler`, Schwere → Priorität, Browser/Fenstergröße/Sprache automatisch. „Meine Meldungen“, IT-Board (Filter „Fehler“), Alle Tickets, Dashboard-Zähler mit BUG.
- **KI-Chat:** Felix (KI) schlägt bei Fehlern in Wich Intern ein Fehler-Ticket vor (`"art": "fehler"`), Karte mit Umschalter IT-Problem / Fehler; Lena gibt Fehlermeldungen als Fehler-Ticket an Felix.
- Webhook und Ticketnummern erkennen `BUG-…`; nächtliche dev-Kopie anonymisiert BUG.
- Doku: „Aufgaben und Tickets“, „Anleitung“ (9b), „Ticketsystem (technisch)“, „Neu in Wich Intern“, Entscheidungslog.

## Kalender (01.12.2026, Branch `dev`)
- **Woche Montag bis Freitag:** Samstag und Sonntag nur, wenn dort Termine liegen (`app/kalender/page.tsx`, `shownDays`); Hinweistext de/en; Wiki „Kalender“, „Neu in Wich Intern“, Entscheidungslog (`doku-updates/2026-12-01.json`).

## Verbesserungen (30.11.2026, Branch `dev`)
- **Mehrfachauswahl für Unteraufgaben:** Kästchen und „Alle auswählen“ auf der Ticket-Seite; gemeinsam ändern: Status, Verantwortlich, Prüfer:in, Fällig am (`components/tickets/SubtaskBulk.tsx`, `bulkUpdateTickets` in `lib/tickets/actions.ts`). Jede Änderung einzeln über it_update – nicht Erlaubtes wird übersprungen und mit Grund genannt.
- **Hinweis „Hauptticket zur Prüfung geben?“**, sobald alle Unteraufgaben erledigt sind (ein Klick).
- **Unteraufgaben ohne Prüfer:in:** Lena übernimmt die Prüfer:in beim Anlegen eines WICH-Tickets mit Unteraufgaben nicht mehr auf die Unteraufgaben (nur Beteiligte). Die Prüfer:in nimmt nur das Haupt-Ticket ab (`lib/ai/lenaActions.ts`, Prompt, Hinweistext, Wiki).
- **Lena-Fehler behoben:** lange Vorschläge ohne Karte (Antwortlänge 1600 → 4000, Block tolerant gelesen, Agent auch ohne `[[lena]]` erkannt), Hinweis „Vorschlag neu anfordern“ bei unvollständigem Block, Unteraufgaben an vorhandenes Ticket (`unteraufgaben_hinzu`), alle genannten Unteraufgaben in den Vorschlag, Sprache bleibt, Fehler gehen als IT-Ticket-Vorschlag an Felix (`lib/ai/ticketDraft.ts`, `lenaActions.ts`, `api/chat/route.ts`, `ChatWidget.tsx`, `LenaCards.tsx`).
- **KI-Chat-Karten:** Kolleg:innen über `/api/people` statt Server-Aktion (leere Prüfer:in-Auswahl, endloses „Wird angelegt …“), „Erneut laden“, Zeitlimit 60 s beim Anlegen/Übernehmen mit Hinweis.
- **„(KI)“ hinter jedem KI-Namen** (Vorgabe Niclas): `agentLabel()` in `lib/ai/agents.ts`, genutzt in Chat, KI-Agenten-Liste, Profil, Stand-up, Gespräch, Porträt-Alt-Text; Texte in de/en; Agenten nennen sich selbst „Felix (KI)“/„Lena (KI)“. Wiki-Seiten KI-Agenten, Aufgaben und Tickets, Als App installieren, Neu in Wich Intern angepasst; Entscheidungslog.
- **App-Symbol:** Web-App-Manifest (`app/manifest.ts`) mit Wich-Symbol in 192/512 px und maskable (`public/icons/`), `favicon.ico`, `apple-icon.png`. Testversion: eigener Name „Wich Intern TEST“ und gelber TEST-Streifen im Symbol. `/manifest.webmanifest` ist im Proxy freigegeben (der Browser lädt es ohne Anmeldung).

## Doku (30.11.2026, Branch `dev`)
- **WICH-7.1 KI-Wissen im Wiki:** `doku-updates/2026-11-30b.json` mit 68 Seiten: „KI-Wissen“ (Übersicht, Firmenwissen 6 Teile + Festlegungen) und „Marketing → Fachwissen“ (Übersicht, 26 Teile je mit Festlegungen). Kopf je Seite: KI-Status, Stand, Quelle; Teile mit der Lockerung vom 30.11. (FA 18) markiert. Erzeugt aus den Word-Dateien von Niclas (pandoc).
- Wiki „Aufgaben und Tickets“: Abschnitt Mehrfachauswahl.
- „Neu in Wich Intern“ (30.11.), „Ticketsystem (technisch)“ (Mehrfachauswahl), „Konten und Dienste“ (OpenRouter-DPA liegt vor, ALL-INKL mit Zwei-Faktor), Entscheidungslog.
- Neue Wiki-Seite **„Wich Intern als App installieren“** (Edge und Chrome, deutsche Menünamen, Ausweg „Verknüpfung erstellen → Als Fenster öffnen“, Entfernen) – `doku-updates/2026-11-30.json`.

## Verbesserungen (27.11.2026, Branch `dev`)
- **Testversion erkennbar:** gelbe Leiste „Testversion“ und „TEST ·“ im Tab, sobald die App nicht mit wich-prod verbunden ist (`lib/stage.ts`, `app/layout.tsx`).
- **Test-Version auf dem Server:** `intern-dev.wich-immobilien.de` (Dienst `wich-intern-dev`, Port 3200, Branch dev, wich-dev, ohne onOffice); `deploy/wich-intern-dev.service`, `deploy/dev-instanz-setup.sh`, `update.sh --dev`; SERVER-SETUP Abschnitt 10.
- **Doku automatisch beim Livegang:** `deploy/update.sh` synchronisiert nach dem Umschalten alle neuen/geänderten `doku-updates/*.json` seit der vorigen Live-Version (merkt sich den Stand in `shared/live-commit`), kopiert `dev-auffrischen.mjs` bei Änderung und läuft aus einer Kopie in `/tmp`. Einmalig beim ersten Mal: Repo vorher aktualisieren (SERVER-SETUP 1.5).
- **PR-Checkliste:** `.github/pull_request_template.md` – Doku, Migrationen, Reihenfolge (erst Datenbank, dann Code), Schritte nach dem Merge.
- **Doku (27.11.2026, Nachmittag):** README (Seiten Aufgaben/Board/Tickets/KI-Agenten, Abschnitt KI-Chat und Agenten, „erst Datenbank, dann Code“), SERVER-SETUP (Migrationen prüfen, GitHub-Webhook eingerichtet und alte Commits nachgetragen, Stand-up im Betrieb), Wiki „Server und Domain“ und „Konten und Dienste“ (Geheimnisse, Migrationsstand).
- **GitHub-Webhook eingerichtet (27.11.2026):** Commits erscheinen Sekunden nach dem Push an den Tickets in wich-prod; alte Commits einmalig nachgetragen.
- **KI-Agentin Lena (WICH-8, 0043):** legt im KI-Chat Aufgaben (alle) und WICH-Tickets mit Unteraufgaben (Admin/Geschäftsführung) an – mit Duplikat-Suche, Vorschau-Karte und Anlegen per Klick; Profil, Porträt, Protokoll, Stand-up und Gespräch wie bei Felix.
- **Lena: Prüfer:in, Beteiligte, Ändern (WICH-8, 0044):** Prüfer:in und Beteiligte auf den Karten (WICH: auch für alle Unteraufgaben, Fälligkeit nur Haupt-Ticket); vorhandene Tickets jeder Serie über die Nummer ändern oder kommentieren – Karte „bisher → neu“, „Übernehmen“; Protokoll `ticket_updated`.
- **Felix nutzt gelöste IT-Tickets (WICH-6.1, 0042):** `ai_search_solutions` liefert passende erledigte IT-Tickets mit Lösung (nie vertraulich); Felix zeigt sie nach dem Wiki mit Link; neue Protokoll-Aktion `ticket_solution`, auch im Stand-up und auf der Agenten-Seite.
- **Lösungsgedächtnis (WICH-6.4, 0041):** IT-Tickets nur mit Lösung schließen (Ursache optional); Lösung oben im Ticket für alle sichtbar; IT-Board öffnet bei fehlender Lösung das Ticket; nächtliche dev-Kopie anonymisiert die Felder.
- **Felix liest Screenshots (WICH-6.5):** angehängte Bilder gehen verkleinert (höchstens 3) mit jeder Frage an die KI (EU, ohne Speicherung) – für Wiki-Suche, Antwort und Ticket-Beschreibung (`lib/ai/chatImages.ts`, `app/api/chat/route.ts`). Hinweis unter dem Eingabefeld.
- **KI-Agenten (WICH-6.7):** Seite „KI-Agenten“ (Menü Wissen) mit Profil je Agent; erster Agent **Felix** (IT-Hilfe) erscheint im Chat mit Porträt (`public/agenten/`), Name und „KI“-Kennzeichen. Protokoll nur mit Aktionen (0039 `ai_agent_actions`), mit Namen nur für Admins.
- **Daily Stand-up und Gespräch mit Agenten (WICH-6.7, 0040):** jeder Agent berichtet erledigt/offen/als Nächstes – automatisch um 9:00 über `/api/cron`, sonst „Status abrufen“; Gespräch mit dem Agenten auf seiner Seite (Text, Mikrofon, Vorlesen). Beides nur Admins.
- **IT-Hilfe im KI-Chat (WICH-6.2, Schritt 1):** erst Lösungen aus dem Wiki, sonst Ticket-Vorschlag als Karte; „Ticket anlegen“ legt ein normales IT-Ticket an (`lib/ai/chatTicket.ts`), Dateien aus dem Chat kommen an das Ticket. Vorschlag-Block `<ticket_vorschlag>` wird nie angezeigt oder vorgelesen (`lib/ai/ticketDraft.ts`).
- **IT-Zuständige (0038):** alle IT-Tickets gehen an `app_settings.it_assignee` (Caleb), nur sie wird benachrichtigt; Ticket-Seite zeigt bei IT-Tickets „Verantwortlich“.
- **@-Erwähnungen** in Ticket-Kommentaren: „@“ öffnet die Liste der Kolleg:innen; Erwähnte bekommen eine Benachrichtigung (Art `mention`, keine E-Mail), nur wenn sie das Ticket sehen dürfen – sonst Hinweis. Erwähnte Namen sind im Kommentar hervorgehoben. Migration 0037 (`it_comment` mit `p_mentions`).
- **Details-Kasten mit einem „Speichern“**: Status, Verantwortlich, Prüfer:in, Priorität und Frist in einem Formular. Vorher speicherte der obere Knopf nur den Status, eine gewählte Prüfer:in ging dabei verloren; außerdem zeigen die Felder nach dem Speichern jetzt den gespeicherten Stand.
- **Arbeitsweise**: ein Arbeits-Branch `dev`, live per Pull Request `dev` → `main`. Doku `doku-updates/2026-11-27b.json` (Aufgaben und Tickets, Neu in Wich Intern, Ticketsystem technisch, Server und Domain, Konten und Dienste, Entscheidungslog), README, SERVER-SETUP.

## WICH-1.4 Livegang (Hostinger)
- **Live auf Hostinger** (25.11.2026): VPS KVM 2 in Deutschland, Ubuntu 26.04 LTS, `deploy/server-setup.sh` (Benutzer `wich`, nur SSH-Schlüssel, Firewall, Sicherheitsupdates, Node 24, cloudflared), Dienst `deploy/wich-intern.service`, Updates mit `deploy/update.sh` (baut, schaltet erst bei Erfolg um, `--zurueck`). Supabase **wich-prod** neu (Migrationen 0001–0035, Auth wie wich-dev). Daten-Umzug wich-dev → wich-prod mit `deploy/daten-umzug.mjs` (Wiki, Tickets, Personen über E-Mail). Cloudflare-Tunnel `wich-intern-server` auf dem Server, Laptop-Tunnel gelöscht. WICH-3 in `main` gemergt (PR #1); der Server läuft auf `main`.
- **wich-dev jede Nacht aufgefrischt** (27.11.2026): `deploy/dev-auffrischen.mjs`, 03:15, Kopie von wich-prod, anonymisiert (IT/AUF und vertrauliche Tickets; keine Notizen, KI-Chats, Ticket-Dateien).
- **Funktionsrechte** (27.11.2026): Migration 0036 gibt die Aufruf-Rechte für Datenbank-Funktionen wie in wich-dev (neue Supabase-Projekte vergeben sie nicht mehr automatisch; `doku:sync` scheiterte in wich-prod an `wiki_doc_sync`).
- **Doku** (27.11.2026): `SERVER-SETUP.md` neu für Hostinger; Wiki `doku-updates/2026-11-27.json`: Server und Domain (neu geschrieben), Konten und Dienste, Entscheidungslog, Fehlerbehebung. README ergänzt (Live-Betrieb, `deploy/`, keine Emojis).

## WICH-3 Ticketsystem

### WICH-3.6 Doku und Abnahme
- **Tabellenrechte für neue Projekte** (25.11.2026, WICH-1.4 Server): Migration 0035 setzt die Rechte der Rollen anon/authenticated/service_role genau wie in wich-dev. Neue Supabase-Projekte (wich-prod) vergeben diese Rechte nicht mehr automatisch – ohne sie fehlten in wich-prod Name, Rollen und Objekte, und die onOffice-Kopie blieb hängen. Bewusst entzogene Rechte (z. B. anon auf profiles, user_roles, pages, audit_log) bleiben entzogen; Abbruch, falls eine Tabelle ohne RLS gefunden wird. Künftige Tabellen bekommen die Rechte automatisch wie in wich-dev.
- **Admin und Anmeldung** (23.11.2026): Auf der Personenseite (Admin → Personen) gibt es das Häkchen „Testkonto“ nicht mehr; der Kasten heißt jetzt „onOffice-Benutzer“ (ein bestehender Testkonto-Wert bleibt beim Speichern erhalten). Ist ein Konto noch gesperrt (z. B. Platzhalter nicht freigeschaltet) und die Person klickt den Link in der E-Mail, steht jetzt „Dein Zugang ist noch nicht freigeschaltet. Bitte wende dich an die IT.“ statt „Link ungültig oder abgelaufen“.
- **Einstellungen, Neuigkeiten, Doku** (23.11.2026): **Liste | Board** wird pro Person in der Datenbank gespeichert (`user_prefs`, Migration 0034) – gleich auf allen Geräten und nach dem Neuladen. **Neuigkeit an alle senden** (Admin → Übersicht): Benachrichtigung in der Glocke für alle aktiven Personen mit Link auf eine Wiki-Seite (Art `news`, `admin_send_news`, Migration 0034). **Doku** `doku-updates/2026-11-23.json`: neue Seiten „Neu in Wich Intern“ und „Server und Domain“ (nur Admins); aktualisiert: Anleitung, Aufgaben und Tickets, Mein Dashboard, Ticketsystem (technisch), Entscheidungslog, Konten und Dienste, Team und Einsicht, Fehlerbehebung.
- **Handy, Teil 1** (23.11.2026): Antippen eines Menüpunkts zeigt sofort eine Rückmeldung (Farbe + kleiner Ladekreis), das Menü schließt sich gleich. Browser-Übersetzung ausgeschaltet (die App hat DE | EN; Chrome hatte „Wich Intern“ übersetzt). Kopfzeile und Logo auf dem Handy: nichts überlappt mehr.
- **Schneller wechseln** (23.11.2026): Beim Klick auf einen Menüpunkt erscheint sofort ein Platzhalter (`app/loading.tsx`, im Wiki `app/wiki/loading.tsx`), statt dass die alte Seite stehen bleibt, bis die neue fertig ist. Seiten, die man vor Kurzem geöffnet hat, kommen aus dem Zwischenspeicher des Browsers (`staleTimes` in `next.config.ts`).
- **Korrekturen nach Test** (23.11.2026): **Zurück** auf einer Ticketseite führt zur Liste, von der man kam (Aufgaben & Tickets mit Reiter, Alle mit Filtern, IT-Board, IT-Hilfe, Mein Dashboard). **Liste | Board** wechselt sofort, ohne Neuladen. **Meine Notizen als Haftnotizen**: optionaler Titel (Migration 0033), mehrzeiliger Text schon beim Anlegen, „Bearbeiten“ schließt sich nach dem Speichern; Farbe wählen (Gelb, Grün, Blau, Rosa, Rot = wichtig, steht oben), Text bearbeiten, kein „Erledigt“ mehr – nur Löschen (Migration 0032). **KI-Chat**: Es werden nur die Ansichten angezeigt, zu denen man wechseln kann; im Vollbild gibt es „Vollbild verlassen“. **Team**: Die Rolle „Admin“ sehen nur Admins.
- **Board-Ansicht und Commits** (23.11.2026): In „Aufgaben & Tickets“ und „Alle“ gibt es oben rechts den Schalter **Liste | Board**. Board = Spalten wie im IT-Board (Neu · In Arbeit · Wartet · Zur Prüfung · Erledigt der letzten 30 Tage), Karten verschieben ändert den Status, Frist auf der Karte; die Wahl wird im Browser gemerkt (Ideen bleiben eine Liste). **Commits am Ticket**: Steht in der **ersten Zeile** einer Commit-Nachricht eine Ticketnummer (z. B. „WICH-3.6: …“), erscheint der Commit im Verlauf des Tickets mit Link zu GitHub – über einen GitHub-Webhook an `/api/github` (Signatur mit `GITHUB_WEBHOOK_SECRET`), Migration 0031. Nur Anzeige, der Status ändert sich nicht. Alte Commits einmalig mit `npm run commits:import` (nach Regeländerung: `-- --neu`). Ein Eltern-Ticket (z. B. WICH-3) zeigt auch die Commits seiner Unteraufgaben, markiert mit „aus WICH-3.4“.
- **Schritt 3** (20.11.2026): **Wiki vollständig** `doku-updates/2026-11-20c.json`: neue Seite **Anleitung: Alles Schritt für Schritt** (jede Funktion: Notizen, Aufgaben, Prüfung, Unteraufgaben, Dateien, IT-Meldung, Entwicklungs-Ticket, Ideen, Tickets finden, Löschen, Kalender, Objekte, Admin); aktualisiert: Projekt und Ziele, Systemüberblick, Entwicklungsumgebung einrichten (onOffice-Schlüssel, alle Skripte), Konten und Dienste, Anmeldung und Sicherheit (alle Seiten, Platzhalter, Ansicht als), Benutzer verwalten, Admin-Dashboard (Einsicht Kundendaten, Papierkorb), Fehlerbehebung (onOffice-, Supabase- und Git-Fälle); KI-Chat, Wiki benutzen, Dokumentationsregeln ohne Emojis. **Letzte Symbole in der App durch Icons ersetzt:** KI-Chat-Fensterknöpfe (Neu, Schwebend, Seitenleiste, Vollbild), Pfeil im Seitenbaum, Statuspunkt im Admin.
- **Schritt 2** (20.11.2026): **Ideen IDEE-x** (Aufgaben & Tickets → „Neue Idee“, nur Admins + Geschäftsführung; Reiter „Ideen“, Filter „IDEE“ unter „Alle“): für wen, Beteiligte, Dateien, keine Prüfer:in, keine Unteraufgaben; In Diskussion · Zurück an Ersteller:in (mit Begründung) · Angenommen/Abgelehnt (nur die Ersteller:in); „Als Ticket anlegen“ macht daraus ein WICH-Ticket mit Beteiligten und der ganzen Diskussion, Idee und Ticket verweisen aufeinander. **Löschen** (nur Admins) auf der Ticket-Seite, weich: **Admin → Papierkorb** stellt wieder her (mit Unteraufgaben). **Meine Notizen** auf dem Dashboard: nur für die Person selbst, optional „Erinnern am“ (Glocke), abhaken, „Als Aufgabe“. Doku `doku-updates/2026-11-20b.json`. Datenbank: `0030_ideen_loeschen_notizen.sql`.
- **Schritt 1** (20.11.2026): **Doku** `doku-updates/2026-11-20.json` (`npm run doku:sync`): neue Seiten Mein Dashboard, Aufgaben und Tickets, Kalender, Objekte (Überblick), onOffice-Anbindung, Ticketsystem (Architektur), Team/Ansicht als/Einsicht Kundendaten (Admin); Entscheidungslog, Offene Punkte und Datenbank ergänzt. **Dateien anhängen in allen Ticket-Formularen** (Aufgabe, Entwicklungs-Ticket, Unteraufgabe, Problem melden, Kommentar): klicken, **auf das Formular ziehen** oder Screenshot mit **Strg + V** – der Screenshot landet in dem Formular, in dem man gerade schreibt. **Keine Emojis mehr** in der App: überall Lucide-Icons (Glocke, Schloss, Auge, Büroklammer, KI-Chat-Knöpfe …); Emojis aus onOffice-Werten werden ausgeblendet. **Unteraufgaben für alle WICH-Tickets** (WICH-1.1–1.4, 2.1–2.4, 4.1–4.4), Stand von WICH-3.x aktualisiert, WICH-1 wieder „In Arbeit“ (1.4 Livegang offen), neues Ticket **KI-Ticket-Assistent** mit 6 Unteraufgaben. Datenbank: `0029_wich_unteraufgaben.sql`.

### WICH-3.5 Rollen-Dashboards
- **Schritt 4** (20.11.2026): **Titelbilder in der Objektliste** wie in onOffice (Tabelle: erste Spalte; Karten: links) – Titelbild, sonst erstes Foto, sonst Platzhalter. Ein onOffice-Aufruf pro Seite (100 Objekte), 15 Minuten im Speicher. Betreuer:in mit farbigen Initialen.
- **Schritt 3** (20.11.2026): **Backoffice** (Rollen Organisation, Geschäftsführung): fehlende Unterlagen aus der Unterlagen-Checkliste über alle Objekte (reserviert/Notar zuerst), Notartermine der nächsten 30 Tage mit fehlenden Unterlagen, ablaufende Fristen (Auftrag bis, Energieausweis gültig bis), offene onOffice-Aufgaben. **Marketing** (Rollen Marketing, Geschäftsführung): Kacheln (aktive Vermarktung, unter 5 Fotos, Texte fehlen, nicht auf der Homepage, Portalanfragen), Exposé-Check je Objekt, meiste Portalanfragen, neue Objekte der letzten 30 Tage. Felder werden in onOffice über ihre Bezeichnung gefunden („CL …“, „Auftrag bis“ …); live gelesen, 10 Minuten im Speicher, nichts gespeichert. Erste Version – Fragenliste an Sandra, Marketing und Niclas als Doc.
- **Schritt 2** (20.11.2026): **Personenfarben wie in onOffice** (Niclas blau, Andreas grün, Hannah orange, Sandra gelb, Caleb türkis). **Maklerbuch**: wer was gemacht hat als farbiger Kreis mit Initialen + Name (auch „Murrmann, Andreas“, „hbruetting“ werden erkannt); Datum „21.10.2025 10:28“, Dauer „1:00 h“ statt „00:00:00 min“, interne Codes (`|indMulti…|`) ausgeblendet. Initialen auch bei Betreuer:in, Aufgaben und im Vertriebs-Dashboard. Reiterleiste ohne Scrollbalken.
- **Schritt 1** (20.11.2026): **Kalender**: Initialen auf jedem Termin bei „Alle“, Umschalter **„Farbe nach: Terminart | Person“** mit Legende, neue Ansicht **Team-Tag** (eine Spalte pro Person, Tag vor/zurück, scrollt seitlich). **Notartermin-Karte**: alle Notartermine des nächsten Tages mit Notarterminen, Countdown zum ersten, laufender „läuft jetzt“, „+n weitere diese Woche“. **Vertrieb** (Rollen Verkauf, Akquise, Geschäftsführung): Objekte nach Status (alle + davon meine), Besichtigungen und Notartermine der nächsten 14 Tage, Maklerbuch-Aktivität der letzten 7 Tage, „Hier mal nachfassen“ (aktive Objekte ohne Aktivität seit 14 Tagen), offene onOffice-Aufgaben – alle sehen alles, Eigenes mit „Meins“. Keine Kundennamen auf dem Dashboard.

### WICH-3.4 onOffice lesend
- **Schritt 8** (20.11.2026): **Objektseite vollständig**: Termine zum Objekt live aus onOffice (kommende/vergangene, nicht nur 7/30 Tage), Interessenten mit letzter Aktivität, Anzahl Maklerbuch-Einträge und Kaufpreisangebot, **passende Suchkunden (Immomatching)**, verknüpfte Objekte (Hauptobjekt/Einheiten), neuer Reiter **Aufgaben**, **Dateien intern + extern** mit Veröffentlichung je Portal (Öffnen über Wich Intern: `/objekte/<id>/datei/<dateiId>`), Maklerbuch-Anhänge. **Protokoll (DSGVO)**: wer welches Objekt/welchen Bereich/welche Datei angesehen hat – nur Person, Zeit, Objekt, Bereich; Admin → **Einsicht Kundendaten**; erscheint nicht im allgemeinen Aktivitäten-Verlauf. 90-Sekunden-Zwischenspeicher, mehrere onOffice-Aufrufe in einer Anfrage. Objektsuche auch über die onOffice-Schnellsuche (Adresse, Eigentümer, externe Nr.). Datenbank: `0028_onoffice_einsicht.sql`.
- **Schritt 7** (20.11.2026): **Maklerbuch-Eintrag öffnen** („Details“): angelegt, zuletzt bearbeitet, E-Mail-Datum, Beratungsebene, Kosten, Dauer, Angeboten für, Merkmale, Absagegrund, alle Kontakte und der **vollständige E-Mail-Text** (als reiner Text, nie als HTML).
- **Schritt 6** (20.11.2026): **Beteiligte** im Kopf (Eigentümer, Käufer, Mieter, Ansprechpartner mit Telefon/E-Mail), Reiter **Interessenten**, **Maklerbuch** (Zeitleiste, bis 500 Einträge) und **Statistik** (Widgets aus onOffice); nur beim Öffnen des Reiters geladen.
- **Schritt 5** (20.11.2026): **Objektseite wie in onOffice**: Reiter Grunddaten · Preise/Flächen · Details · Freitexte · Dateien · Termine mit denselben Boxen wie in onOffice (auch Wichs eigene, z. B. „Unterlagen Checkliste“ mit Fortschritt); leere Felder ausgeblendet, „Leere Felder anzeigen“; Titelbild im Kopf; Fotos und Dokumente.
- **Fix 4b** (20.11.2026): „onOffice 141: Unknown field“ auf der Objektseite – nur echte Felder werden abgefragt; lehnt onOffice ein einzelnes Feld ab, wird es übersprungen.
- **Schritt 4** (20.11.2026): **Objekt-Detailseite** `/objekte/<id>`: Kopf mit Objekt-ID, Status, Art, Adresse, Betreuer:in und Eckdaten (Preis, Wohnfläche, Zimmer, Grundstück, Baujahr); darunter **alle ausgefüllten onOffice-Felder** – beim Öffnen live aus onOffice gelesen (nur lesen, nicht gespeichert), gruppiert (Verwaltung, Preise & Kosten, Flächen & Zimmer, Lage, Ausstattung, Zustand & Energie, Weitere Angaben, Beschreibungstexte), Ja/Nein-Felder als „Merkmale“, Termine zu diesem Objekt aus dem Kalender. **Objektliste**: jede Zeile/Karte öffnet das Objekt; auf halbem Bildschirm Karten, am großen Bildschirm Tabelle mit eigenem Scrollbereich (links/rechts und hoch/runter, Kopfzeile bleibt stehen).
- **Fix 1** (20.11.2026): Wochenansicht größer – eine Stunde ist jetzt 76 statt 52 Pixel hoch; kurze Termine (z. B. 15 Minuten) sind mindestens so hoch, dass Uhrzeit und Betreff in einer Zeile lesbar sind, und überdecken den nächsten Termin nicht mehr (stehen dann nebeneinander). Beim Darüberfahren hebt sich ein Termin hervor; der volle Text steht im Tooltip.
- **Schritt 3** (20.11.2026): **Premium-Ansicht für Kalender und Dashboard.** Kalender: **Wochenansicht** wie Google/Outlook (Zeitachse, Termine als farbige Blöcke in echter Länge, überlappende nebeneinander, rote Jetzt-Linie, Woche vor/zurück, „Heute“), Umschalter Woche/Liste, Farben je Terminart mit Legende; auf dem Handy automatisch Liste. Dashboard: Kopf mit Tageszusammenfassung, Zahlen-Karten mit Farbleiste, **„Heute“ als Zeitleiste** (laufender Termin „läuft jetzt“, Countdown zum nächsten, vergangene ausgegraut), **Notartermin-Karte** im Wich-Blau-Verlauf, **Wochenleiste** mit 7 Tageskacheln und Punkten je Terminart, „Nächste Tage“ ohne Doppelungen, „Meine Objekte“ als Kacheln. Kürzere Adressen (ohne „Deutschland“), Terminart nicht doppelt.
- **Schritt 2c** (20.11.2026): **Echte Kolleg:innen statt Testkonten.** `npm run team:anlegen` legt Platzhalter-Konten aus onOffice an (Name, E-Mail, onOffice-Benutzer; Anmeldung gesperrt, keine E-Mails). Admins können sie nur ansehen („Ansicht als“, nie im Namen handeln), Aufgaben kann man ihnen schon geben; E-Mails erst nach Freischaltung. Admin → Personen: **„Zugang freischalten“** (danach „Passwort vergessen“ + Authenticator). `npm run testkonten:loeschen` entfernt die Testkonten und Tickets, an denen nur Testkonten beteiligt waren. Beide Skripte zeigen ohne `-- --ja` nur eine Vorschau. Datenbank: `0027_platzhalter.sql`.
- **Schritt 2b** (20.11.2026): **Team-Seite** (Menü Wissen → Team, für alle): wer hat welche Rolle – Name, Rollen, E-Mail, verknüpfter onOffice-Benutzer; Filter nach Rolle, Suche. Testkonten nur für Admins. Rollen anderer nur über `team_directory()`, die Rollentabelle bleibt geschützt. Datenbank: `0026_team.sql`.
- **Schritt 2** (20.11.2026): **Kopie aus onOffice** (nur lesen) alle 15 Minuten in die eigene Datenbank: Mitarbeitende, alle Objekte (Nr., Titel, Art, Vermarktungsart, Status, Adresse, Preis, Betreuer), Termine gestern bis +30 Tage (private ohne Betreff). Läuft im Hintergrund, wenn jemand Dashboard/Kalender/Objekte öffnet und die Kopie älter als 15 Minuten ist; im Admin „onOffice jetzt abgleichen“. **Mein Dashboard**: eigene Termine in „Als Nächstes“ (Countdown auf die Minute) und „Diese Woche“, **nächster Notartermin hervorgehoben**, „Meine Objekte“ nach Status. **Kalender** (Team, Filter Person/Terminart/Zeitraum) und **Objekte** (Suche, Status, Betreuer:in, Vermarktung; Handy-Karten). Admin → Personen: onOffice-Benutzer aus Liste wählen. Admin → Systemstatus: onOffice-Stand. Datenbank: `0025_onoffice.sql`.
- **Schritt 1** (20.11.2026): **Verbindungstest** `npm run onoffice:test` – prüft Token/Secret (HMAC Version 2), listet die onOffice-Benutzer (für die Zuordnung im Profil), die Objekt-Feldnamen, die Anzahl der Objekte und die Terminarten der nächsten 14 Tage. Liest nur, gibt keine Kundendaten aus. Zugang in `web/.env`: `ONOFFICE_API_TOKEN`, `ONOFFICE_API_SECRET` (nur Server).

### Oberfläche
- **Update C** (20.11.2026): **Firmenlogo** (offizielle SVG) oben im Seitenmenü und auf den Anmeldeseiten, darunter „INTERN“ in Wich-Blau; auf dem Handy das Haus-Symbol. Heller Logo-Satz für den Dunkelmodus. **Browser-Tab-Icon**: Haus-Symbol weiß auf Wich-Blau (`src/app/icon.svg`). **Markenfarben**: Wich-Blau #028ccc (bestätigt durch das Logo – offene Frage #008bcc erledigt) und neu Wich-Grau #797777 (`brand-grey`) für Gruppenüberschriften und kleine Beschriftungen. Logo-Dateien in `web/public/brand/`.
- **Update B** (20.11.2026): **Icons** (Lucide, Paket `lucide-react`) statt Emojis in Menü, Kopfzeile, Dashboard, Tickets, Board. **Einheitlicher Stil**: Karten mit runden Ecken und leichtem Schatten, einheitliche Buttons und Eingabefelder (`card`, `btn`, `field` in globals.css), mehr Abstand. **Ticket-Seite wie Jira**: links Beschreibung, Anhänge, Unteraufgaben (mit Fortschrittsbalken), Verlauf als Zeitleiste; rechts „Details“ (Status, Verantwortlich, Prüfer:in, Priorität, Frist – mit einem Speichern-Knopf), Beteiligte, Vertraulich. **Handy**: „Alle“ zeigt Karten statt Tabelle, größere Menü-Einträge. **Dunkelmodus** für die neuen Bausteine geprüft.
- **Update A** (20.11.2026): **KI-Assistent** bleibt bei jeder Fenstergröße sichtbar (das schwebende Fenster wird immer in den sichtbaren Bereich geholt – vorher lag es auf halbem Bildschirm außerhalb). **Menü neu**: Arbeit (Mein Dashboard · Aufgaben & Tickets · IT-Hilfe), Wissen (Wiki · KI-Assistent), Verwaltung (IT-Board · Admin). „Alle Tickets“ ist jetzt der Reiter **„Alle“** in „Aufgaben & Tickets“. **Mein Dashboard** (statt „Mein Tag“): Zahlen, **„Als Nächstes“ mit Countdown**, **„Diese Woche“** Tag für Tag (eigene Fristen und was ich prüfe); Wiki-Kachel und Systemstatus entfernt. **Systemstatus** jetzt im Admin-Bereich (Datenbank, KI, E-Mail – nur „eingerichtet/fehlt“, nie Schlüssel).

### WICH-3.2 Aufgaben und Beteiligte
- **Fix 2** (20.11.2026): Ticket „Livegang Wich Immobilien Intern (WICH-1.4)“ mit 12 Unteraufgaben wieder entfernt – war nicht besprochen. Regel: Es werden nur besprochene Tickets angelegt. Datenbank: `0024_livegang_ticket_entfernen.sql`.
- **Update 8** (20.11.2026): **Unteraufgaben mit Punkt-Nummer** (Entscheidung Caleb): Unteraufgaben von WICH-3 heißen WICH-3.1, WICH-3.2 … (auch AUF-5.1, IT-2.1) – man sieht an der Nummer, wozu sie gehören; Unteraufgaben verbrauchen keine eigene Nummer mehr. Einmalige Umstellung: Unteraufgaben umnummeriert (unsere Plan-Nummern 3.1–3.6 passen), Haupt-Tickets lückenlos neu durchnummeriert (WICH-1 bis 4 bleiben), „WICH-3.x“ aus Titeln entfernt, Verlauf/Benachrichtigungen angepasst. Datenbank: `0023_unternummern.sql`.
- **Update 7** (20.11.2026): **Verlauf zeigt genau, was geändert wurde**: Titel als „alt → neu“ mit markierten Änderungen; bei der Beschreibung „Änderung anzeigen“ (rot durchgestrichen = entfernt, grün = neu) – auch einzelne Buchstaben. Dafür werden alter und neuer Text gespeichert (gilt für Änderungen ab diesem Update). Datenbank: `0022_verlauf_text.sql`.
- **Update 6** (20.11.2026): **🔒 Vertraulich (Datenschutz)** an jedem Ticket: dann sehen es nur Beteiligte (Ersteller:in, Verantwortliche:r, Prüfer:in, hinzugefügte Personen; bei IT-Meldungen zusätzlich die Admins) – auch keine anderen Admins. Unteraufgaben folgen dem Haupt-Ticket. Häkchen beim Anlegen (Aufgabe, Entwicklungs-Ticket, Problem melden, Unteraufgabe) und auf der Ticket-Seite. Im Admin-Protokoll steht statt des Titels nur „🔒“. Verlauf zeigt jetzt auch angehängte Dateien und Vertraulichkeits-Änderungen. Datenbank: `0021_vertraulich.sql`.
- **Update 5** (20.11.2026): **Alle sehen alle Tickets und Aufgaben** (Entscheidung Caleb) – neue Seite **🔎 Alle Tickets** (`/tickets/alle`) mit Filtern: Suche, Art (WICH/IT/AUF), Status (offen/erledigt/…), Person + Rolle (verantwortlich, erstellt, Prüfer:in, beteiligt), Priorität, überfällig; Filter stehen in der Adresse (teilbar). Dashboards zeigen weiter nur das Eigene. Ändern bleibt bei Verantwortlichen/Ersteller:in/Prüfer:in/Admins. **Unsere offene Arbeit als Tickets**: WICH-3 mit Unteraufgaben 3.1–3.6, neues Ticket „Livegang (WICH-1.4)“ mit 12 Unteraufgaben; Niclas als Prüfer. **Warnung im Terminal behoben** („Using the user object as returned from supabase.auth.getSession()…“): Der Authenticator-Status kommt jetzt aus dem geprüften Login-Token statt aus dem Cookie. Datenbank: `0020_alle_tickets.sql`.
- **Update 4** (20.11.2026): **Prüfer:in (Supervisor)** auf jedem Ticket, getrennt von Ersteller:in und verantwortlicher Person (z. B. Ticket für mich, Niclas prüft). Neuer Status **„Zur Prüfung“** (Board jetzt 5 Spalten). Mit Prüfer:in setzt **nur die Prüfer:in** „Erledigt“ („✓ Abnehmen“); Zurückschicken nur mit Begründung (wird Kommentar). Standard beim Anlegen für jemand anderen: ich bin Prüfer:in; für mich selbst: niemand (frei wählbar). Ändern/entfernen dürfen Ersteller:in, Verantwortliche:r, Admins – die bisherige Prüfer:in bekommt eine 🔔. Aufgaben: neuer Reiter „Zu prüfen“. Datenbank: `0019_pruefung.sql`.
- **Update 3** (20.11.2026): **Schwaches Internet**: Kein „Abmelden“ mehr bei Verbindungsproblemen – Menü und KI-Chat bleiben, gelbe Leiste „Verbindung schwach – Neu laden“, Seiten zeigen „Erneut versuchen“ (lädt automatisch neu, wenn das Internet zurück ist). KI-Chat: Frage geht nicht verloren (ein automatischer zweiter Versuch, sonst „↻ Erneut senden“, Text bleibt im Feld); ohne Internet wird die Frage gesendet, sobald die Verbindung zurück ist (Anzeige „📶 Offline“); bricht die Verbindung während der Antwort ab, schreibt der Server die Antwort fertig und speichert sie – der Chat lädt sie nach. Doppelt gesendete Fragen werden nur einmal gespeichert. Sprache: längere Wartezeit + zweiter Versuch beim Umwandeln; bei Problemen bleibt die Aufnahme gespeichert („↻ Aufnahme erneut senden“); Vorlesen weicht bei schlechter Verbindung auf die Gerätestimme aus.
- **Fix 1** (19.11.2026): Board, Aufgaben und Ticket-Seiten blieben leer (die Abfrage des Haupt-Tickets in derselben Abfrage schlug fehl) – Haupt-Ticket wird jetzt getrennt geladen; Fehler erscheinen im Terminal. „Offene Tickets“ zählt für Admins nur noch das IT-Board (WICH + IT). Schneller: die angemeldete Person wird pro Seitenaufruf nur noch einmal ermittelt.
- **Update 2** (19.11.2026): **Unteraufgaben wie in Jira**: jedes Ticket (WICH, IT, AUF) kann Unteraufgaben haben (eine Ebene), mit eigener Nummer im selben Kreis, eigener verantwortlicher Person, Frist und Priorität. Sichtbar für alle, die das Haupt-Ticket sehen; anlegen darf, wer das Haupt-Ticket ändern darf. Ein Ticket kann erst „Erledigt“ werden, wenn alle Unteraufgaben erledigt sind; wird eine wieder geöffnet, geht das Haupt-Ticket zurück auf „In Arbeit“. Board zeigt „↳ Teil von …“ und Fortschritt (z. B. 2/3). Datenbank: `0018_unteraufgaben.sql`.
- **Update 1** (19.11.2026): **Aufgaben AUF-x** (`/aufgaben`, Menü ✅): an sich selbst oder Kolleg:innen (z. B. Niclas → Caleb), mit Frist, Priorität und Beteiligten; Ansichten „Für mich“, „Von mir vergeben“, „Beteiligt“. **Entwicklungs-Tickets WICH-x** nur noch von Admin + Geschäftsführung, auch „für“ jemanden, mit Frist und Beteiligten. **Beteiligte** auf jedem Ticket (WICH, IT, AUF): sehen alles, 🔔 bei Status/Kommentar, kommentieren und Dateien anhängen; hinzufügen durch Ersteller:in, verantwortliche Person, Admins; man kann sich selbst herausnehmen. Status ändern: WICH/IT Admins + verantwortliche Person, AUF verantwortliche Person + Ersteller:in. Aufgaben sehen nur Beteiligte (Admins nur bei Testkonten). „Mein Tag“: Heute fällig, Überfällig, Offen für mich mit echten Zahlen. Datenbank: `0017_aufgaben.sql`.

### WICH-3.3 IT-Tickets und eigenes Board
- **Update 1** (19.11.2026): **Problem melden** (`/tickets`, Menü 🎫, für alle): geführte Fragen (Bereich, was wolltest du tun, was ist passiert, seit wann, kannst du weiterarbeiten), Priorität wird vorgeschlagen, Screenshots/PDFs (📎 oder Strg + V). **Meine Meldungen** mit Status, Verlauf und Kommentaren. **IT-Board** (`/board`, nur Admins): Neu · In Arbeit · Wartet · Erledigt, Karten per Ziehen verschieben, Filter WICH/IT. **Eigene Tickets** WICH-x (Nummer automatisch), **Meldungen** IT-x. Vollständiger Verlauf je Ticket (Grundlage für die KI später). 🔔 neues Ticket → Admins (dringend zusätzlich per E-Mail), Status/Kommentar → meldende Person. „Ansicht als …“ im Testmodus: melden/kommentieren im Namen der Person, gespeichert als „Caleb als …“. „Mein Tag“: Kachel „Offene Tickets“ zeigt echte Zahlen. WICH-1 bis WICH-4 sind vorbelegt. Datenbank: `0016_it_tickets.sql`.

### WICH-3.1 Grundgerüst
- **Fix 1** (19.11.2026): Seitenmenü am Computer wurde nach links verschoben/zusammengedrückt (Symbole und Name abgeschnitten) – jetzt feste Breite. Wiki-Text im Dunkelmodus war kaum lesbar – jetzt helle Schrift.
- **Update 1** (19.11.2026): Neues **gemeinsames Layout** für alle: Seitenmenü links (auf dem Handy über ☰), Menü je Rolle (Mein Tag, Wiki, KI-Chat, Admin; Aufgaben/Tickets/IT-Board erscheinen mit WICH-3.2/3.3). **Hell-/Dunkelmodus** (🌙/☀️ oben, Standard hell, pro Browser gemerkt). Startseite heißt jetzt **„Mein Tag“** (Begrüßung, Rollen, Platzhalter-Kacheln für Aufgaben/Tickets). Personen im Admin: **onOffice-Benutzer** und **Testkonto** je Person; **„Ansicht als …“** (Admins sehen Wich Immobilien Intern wie eine andere Person, gelbe Leiste, Start/Ende im Protokoll); Modus im Admin-Bereich: Testmodus (im Namen handeln, nur wich-dev) oder „Nur Vorschau“. Skript `npm run testkonten` legt Testkonten je Rolle an (nur wich-dev, erfundene Daten, Anmeldung gesperrt). Datenbank: `0015_grundgeruest.sql`.

## WICH-1 Dokumentationsplattform

### WICH-1.4 Anleitung und Abnahme
- **Server, Schritt 2** (23.11.2026): Domain umgezogen (DNS bei Cloudflare, Tunnel `wich-intern` → `intern.wich-immobilien.de`). **Deutsche E-Mail-Vorlagen** für Supabase (`supabase/email-vorlagen/`, Links über die Site URL auf `/auth/bestaetigen`). **Handy**: nichts ragt mehr seitlich heraus (kein weißer Rand, kein Herauszoomen), Kopfzeile und Logo auf dem Handy kompakter.
- **Server, Schritt 1** (20.11.2026): **Wich Intern als Server** – vorerst auf unserem Rechner, später auf einem VPS (Hostinger, Deutschland). `npm run server` baut die App, startet sie auf Port 3100, startet sie nach einem Absturz neu und ruft **alle 5 Minuten** `/api/cron` auf (geschützt mit `CRON_SECRET`): Notiz-Erinnerungen auch ohne geöffnete App, onOffice-Kopie alle 15 Minuten auch ohne Seitenaufruf. Cloudflare nur für die Domain: DNS von wich-immobilien.de und Cloudflare Tunnel zu `intern.wich-immobilien.de` (keine offenen Ports, HTTPS durch Cloudflare, keine Kosten). Einstellungen für den Server in `web/.env.production.local` (nie in Git).
- **Kleinigkeit (für den nächsten Build):** Menüpunkt „KI-Chat“ oben entfernt – der Chat ist über den schwebenden Chat-Knopf unten rechts erreichbar.
- **Update 1** (18.11.2026): **Admin-Dashboard** unter `/admin` (Navigation „Admin“, nur Rolle Admin): Übersicht (Personen, Wiki, KI-Chat-Summen, OpenRouter-Guthaben), Personen (einladen, Rollen, deaktivieren, Authenticator zurücksetzen, sichtbare Seiten, Änderungen), Wer sieht was, Aktivitäten mit Namen. **Zugriff vergeben nur noch Admins** (auch nicht Mitglieder vertraulicher Bereiche). Keine Chat-Inhalte, keine KI-Nutzung pro Person. Datenbank: `0013_admin_dashboard.sql`. Doku: neue Seite „Admin-Dashboard“, Doku-Update `doku-updates/2026-11-18g.json`.

### WICH-1.3 KI-Chat
- **Update 3.1** (19.11.2026): Gespräch: Antwort wird **schon während des Schreibens Satz für Satz vorgelesen** (keine Wartezeit mehr). Eingabebereich größer und aufgeräumt: großes Textfeld, darunter gut sichtbar **🎙 Gespräch starten**, **🎤 Diktieren**, Sprache, **Senden**. Sprache fürs Sprechen wählbar (DE/EN, weitere per `VOICE_LANGUAGES`), nicht mehr geraten. Doku: „App“ heißt jetzt **Wich Immobilien Intern**. Doku-Update `doku-updates/2026-11-19b.json`.
- **Fix:** „＋ Neuer Chat“ legt jetzt wirklich einen neuen Chat an (vorher wurde die nächste Frage in den zuletzt offenen Chat geschrieben).
- **Update 3** (19.11.2026): **Sprache** im KI-Chat: **Diktieren** (überall Strg + Leertaste halten, oder 🎤) und **Gespräch** (🎙, freihändig, Antworten werden vorgelesen). Spracherkennung Voxtral (Mistral) über OpenRouter EU, Vorlesen mit Voxtral TTS (EU) oder Gerätestimme. Aufnahmen werden nie gespeichert. Admin-Übersicht zeigt Sprach-Minuten/Zeichen. Menüpunkt „KI-Chat“ oben entfernt (💬 unten rechts). Datenbank: `0014_ki_sprache.sql`. Doku-Update `doku-updates/2026-11-19.json`.
- **Update 2** (18.11.2026): KI-Chat als **Fenster**, das beim Navigieren offen bleibt: schwebend (verschiebbar, Größe änderbar), am rechten Rand (Seite rückt nach links) oder Vollbild; Links öffnen die Seite dahinter. **Gespeicherte Chats** wie bei ChatGPT/Claude (Liste, öffnen, umbenennen, löschen, neuer Chat), jeder Chat mit Gesprächsverlauf; nur für die Person selbst sichtbar, 6 Monate unbenutzt → gelöscht. **Kein Fragen-Limit** mehr. Datenbank: `0012_ki_chat_verlauf.sql`. Doku-Update `doku-updates/2026-11-18f.json`.
- **Update 2.1** (18.11.2026): KI antwortet natürlicher: Begrüßung kurz zurück + „Wie kann ich helfen?“ (ohne Vorschläge, ohne Suche); nicht im Wiki oder sensibel (z. B. Gehalt) → nur „Dazu habe ich keine Informationen.“; keine Kommentare über Suche/Quellen/leere Seiten; „Wer bin ich?“ mit Name und Rollen; nur tatsächlich benutzte Quellen werden angezeigt. App nutzt die **ganze Bildschirmbreite** (vorher mittig begrenzt).
- **Update 1** (18.11.2026): **KI-Chat „Frag das Wiki“** unter `/chat` (Navigation „KI-Chat“). Antworten nur aus Wiki-Seiten, die die Person sehen darf, **nie** aus 🔒 Bereichen; Quellen als Links; gestreamte Antwort; Gespräch wird nicht gespeichert. KI über OpenRouter **EU** (`eu.openrouter.ai`, ZDR), Modell Claude Haiku 5.5, 50 Fragen/Person/Tag. Datenbank: `0011_ki_chat.sql`. Doku: neue Seite „KI-Chat“, Doku-Update `doku-updates/2026-11-18e.json`.
- **Fix Seitenbaum:** Abschnitte über der geöffneten Seite lassen sich jetzt zuklappen (vorher blieben sie zwangsweise offen).

### WICH-1.2 Dokumentationsseiten
- **Update 7** (18.11.2026): **Suche** (🔍 über dem Seitenbaum, `/wiki/suche`; deutsch + Wortanfänge, nur sichtbare Seiten). **Seiten verschieben/ordnen**: Admins per Ziehen im Seitenbaum („⇅ Seiten ordnen“), alle mit Recht über „Verschieben“; alte Adressen leiten weiter. **Benachrichtigungen** 🔔 (neuer Vorschlag → Admins, freigegeben/abgelehnt → Verfasser:in, Doku-Konflikt → Admins), optional per E-Mail über die Brevo-API (`BREVO_API_KEY`). Datenbank: `0010_wiki_suche_verschieben_hinweise.sql`. Doku-Update `doku-updates/2026-11-18d.json`.
- **Update 6** (18.11.2026): **Bilder und PDFs** in Wiki-Seiten (📎 hochladen, im Editor auch „/“ → Bild, Ziehen/Ablegen, Strg+V), max. 10 MB, PNG/JPG/WebP/GIF/PDF. **Zeichnungen mit Excalidraw** (✏️ Neue Zeichnung / Zeichnung bearbeiten). Dateien in Supabase Storage (privat), Zugriff wie die Seite (auch 🔒), nie gelöscht/überschrieben; Auslieferung über `/wiki/datei/…`. Excalidraw-Schriften vom eigenen Server. Git-Export lädt Bilder nach `docs/bilder/wiki/` und nennt keine Namen vertraulicher Seiten mehr. Datenbank: `0009_wiki_dateien.sql`. Doku-Update `doku-updates/2026-11-18c.json`.
- **Update 5** (18.11.2026): **Zugriff einstellen** in der Oberfläche (Knopf „Zugriff“): sichtbar für Rollen und einzelne Personen, Bereichs-Bearbeiter, optional für alle Unterseiten. **Vertrauliche Bereiche 🔒**: nur namentlich eingetragene Personen sehen sie – auch Admins nicht; Mitglieder ändern direkt, verwalten die Personenliste und können die Vertraulichkeit aufheben. Kein Titel/Pfad im Protokoll, kein Git-Export, keine Doku-Updates in vertraulichen Bereichen. Datenbank: `0008_wiki_zugriff.sql` (per `npx supabase db push --remote`). Doku-Update `doku-updates/2026-11-18b.json`.
- **Update 4.2** (18.11.2026): Skripte lesen `web/.env` robuster (`web/scripts/env.mjs`), nennen bei Fehlern nur die Namen der gefundenen Variablen (nie Werte) und erkennen einen versehentlich eingetragenen Publishable Key. Supabase CLI eingerichtet (`supabase/config.toml`).
- **Update 4.1** (18.11.2026): Doku-Updates ohne SQL Editor: `npm run doku:sync` spielt `doku-updates/*.json` ein und zeigt pro Seite aktualisiert / unverändert / ⚠ KONFLIKT. Datenbank-Änderungen künftig per Supabase CLI (`npx supabase db push`). `0008_doku_…sql` entfällt.
- **Update 4** (18.11.2026): Seitenbaum auf- und zuklappbar. Jede Seite zeigt „Erstellt von“ und „Zuletzt geändert von“. Versionen mit Autor:in, freigebendem Admin und Notiz; Vergleich rot/grün; Admins können jede Änderung rückgängig machen. Neues **Änderungsprotokoll** für das ganze Wiki. **Doku-Abgleich** `wiki_doc_sync()`: Doku-Updates überschreiben nie Änderungen aus dem Wiki, sondern landen als ⚠ Konflikt in den Freigaben. **Wiki-Export nach Git** (`npm run wiki:export`, ohne vertrauliche Bereiche). Datenbank: `0007_wiki_verlauf.sql`.
- **Update 3** (18.11.2026): Wiki-Struktur nach Organigramm: Allgemein, Geschäftsführung, Business Development (Entwicklung, IT & Infrastruktur), Marketing, Akquise, Verkauf, Finanzen, Personal, Organisation – mit Rollen-Seiten als Vorlagen. Technische Doku unter Business Development (Adressen unverändert). Neue Rollen je Bereich, Bereichs-Bearbeiter, Finanzen/Personal/Geschäftsführung vertraulich. Startseite = Firmen-Wiki. Handy-Darstellung (`viewport`). Datenbank: `0006_wiki_struktur.sql`.
- **Update 2** (18.11.2026): Bearbeiten im Browser mit Block-Editor (BlockNote, „/“-Menü, Mermaid-Diagramme), Reiter Markdown und Vorschau. Admins veröffentlichen direkt; alle anderen schlagen vor (neue Seiten unter jeder lesbaren Seite, Änderungen an eigenen Seiten bzw. Seiten ihres Bereichs) – Freigabe durch Admins unter „Freigaben“ (nur mit Authenticator-Code). „Meine Vorschläge“ mit Status und Kommentar, Versionen ansehen und (Admins) wiederherstellen. Datenbank: `0004_wiki_editing.sql`. Doku-Aktualisierung `0005_wiki_docs_update.sql` (überschreibt nur unbearbeitete Seiten), neue Seite „Wiki benutzen“.
- **Update 1** (17.11.2026): Wiki in der App unter `/wiki`: Seitenbaum, Brotkrumen, formatierte Seiten mit Tabellen und gezeichneten Mermaid-Diagrammen, „Sichtbar für“ je Seite. Datenbank: `pages`, `page_access`, `page_versions` mit Zugriffsregeln, Versionen und Volltextsuche (`0002_wiki.sql`). Die 15 Doku-Seiten aus `docs/` sind importiert (`0003_wiki_import_docs.sql`). Navigation „Dashboard / Wiki“ im Kopf, Wiki-Kachel im Dashboard.

### Dokumentation
- **17.11.2026:** Dokumentation als Seitenbaum unter `docs/` angelegt (Überblick, Architektur mit Diagrammen, Entwicklung, Betrieb, Admin, Entscheidungslog, offene Punkte, Seitenvorlage, Dokumentationsregeln). Alte Einzeldateien `docs/supabase-e-mail-vorlagen.md` und `docs/admin-authenticator-zuruecksetzen.md` sind in den Seitenbaum umgezogen.

### WICH-1.1 Login und Rollen
- **Update 3c** (17.11.2026): Button „E-Mail erneut senden“ (mit 60-Sekunden-Wartezeit) nach der Registrierung, nach „Passwort vergessen“ und bei der Anmeldung, wenn die E-Mail-Adresse noch nicht bestätigt ist. E-Mail-Versand läuft über Brevo (Domain wich-immobilien.de authentifiziert).
- **Update 3b** (17.11.2026): Authenticator-App (TOTP) ist Pflicht: Einrichtung mit QR-Code beim ersten Login, Code-Abfrage bei jeder Anmeldung. Türsteher leitet automatisch weiter. Dashboard zeigt Name und Rollen. Anleitung zum Zurücksetzen durch Admins in `docs/admin-authenticator-zuruecksetzen.md`.
- **Update 3a.1** (17.11.2026): E-Mail-Links öffnen jetzt eine Seite mit Bestätigen-Button, damit Sicherheitsfilter (Microsoft Defender) den Einmal-Link nicht vorab verbrauchen. Supabase-Standardlinks (`?code=`) werden ebenfalls akzeptiert.
- **Update 3a** (17.11.2026): Registrierung (nur Freigabeliste), E-Mail-Bestätigung, Anmeldung, Abmeldung, Passwort vergessen / neu setzen, Türsteher (`proxy.ts`) für alle Seiten, Dashboard. An- und Abmeldungen werden protokolliert. Alles auf Deutsch und Englisch.
- **Update 2.1** (17.11.2026): `next.config.ts` korrigiert – Tailwind-Anbindung (`@tailwindcss/turbopack`) wiederhergestellt, Vorab-Rendering abgeschaltet (`cacheComponents: false`), weil jede Seite vom angemeldeten Benutzer abhängt.
- **Update 2** (17.11.2026): App-Grundgerüst (Next.js) im Ordner `web/`, Sprachumschalter Deutsch/Englisch für die ganze App, Verbindung zu Supabase, Startseite mit Verbindungsprüfung.
- **Update 1** (17.11.2026): Repo-Grundstruktur und Datenbank-Grundlage – Freigabeliste, Rollen, Profile, Protokoll, Pflicht zum Authenticator-Code.
