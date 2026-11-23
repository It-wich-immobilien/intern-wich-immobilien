# E-Mail-Vorlagen für Supabase (Deutsch)

Supabase → Projekt → **Authentication → Emails → Templates**. Für jede Vorlage: Betreff ersetzen, den Inhalt der passenden Datei komplett in „Message body“ (Source) einfügen, **Save**. Für wich-dev und später wich-prod gleich.

| Vorlage in Supabase | Betreff | Datei |
|---|---|---|
| Confirm signup | Wich Intern: E-Mail-Adresse bestätigen | 1-confirm-signup.html |
| Invite user | Wich Intern: Deine Einladung | 2-invite-user.html |
| Magic link | Wich Intern: Dein Anmeldelink | 3-magic-link.html |
| Change email address | Wich Intern: Neue E-Mail-Adresse bestätigen | 4-change-email.html |
| Reset password | Wich Intern: Neues Passwort festlegen | 5-reset-password.html |
| Reauthentication | Wich Intern: Dein Bestätigungscode | 6-reauthentication.html |

Wichtig:
- Die Links bauen auf der **Site URL** auf (Authentication → URL Configuration). Sie muss `https://intern.wich-immobilien.de` sein.
- Die Links führen auf `/auth/bestaetigen`: Erst der Klick auf den Button dort verbraucht den Einmal-Code. So können E-Mail-Scanner (z. B. Microsoft Defender) den Link nicht vorher „verbrauchen“.
- Kein Logo als Bild: viele E-Mail-Programme blockieren Bilder; der Kopf „Wich Intern“ ist reiner Text.
