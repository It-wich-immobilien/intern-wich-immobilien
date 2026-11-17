# Changelog

## WICH-1 Dokumentationsplattform

### WICH-1.1 Login und Rollen
- **Update 3c** (17.11.2026): Button „E-Mail erneut senden“ (mit 60-Sekunden-Wartezeit) nach der Registrierung, nach „Passwort vergessen“ und bei der Anmeldung, wenn die E-Mail-Adresse noch nicht bestätigt ist. E-Mail-Versand läuft über Brevo (Domain wich-immobilien.de authentifiziert).
- **Update 3b** (17.11.2026): Authenticator-App (TOTP) ist Pflicht: Einrichtung mit QR-Code beim ersten Login, Code-Abfrage bei jeder Anmeldung. Türsteher leitet automatisch weiter. Dashboard zeigt Name und Rollen. Anleitung zum Zurücksetzen durch Admins in `docs/admin-authenticator-zuruecksetzen.md`.
- **Update 3a.1** (17.11.2026): E-Mail-Links öffnen jetzt eine Seite mit Bestätigen-Button, damit Sicherheitsfilter (Microsoft Defender) den Einmal-Link nicht vorab verbrauchen. Supabase-Standardlinks (`?code=`) werden ebenfalls akzeptiert.
- **Update 3a** (17.11.2026): Registrierung (nur Freigabeliste), E-Mail-Bestätigung, Anmeldung, Abmeldung, Passwort vergessen / neu setzen, Türsteher (`proxy.ts`) für alle Seiten, Dashboard. An- und Abmeldungen werden protokolliert. Alles auf Deutsch und Englisch.
- **Update 2.1** (17.11.2026): `next.config.ts` korrigiert – Tailwind-Anbindung (`@tailwindcss/turbopack`) wiederhergestellt, Vorab-Rendering abgeschaltet (`cacheComponents: false`), weil jede Seite vom angemeldeten Benutzer abhängt.
- **Update 2** (17.11.2026): App-Grundgerüst (Next.js) im Ordner `web/`, Sprachumschalter Deutsch/Englisch für die ganze App, Verbindung zu Supabase, Startseite mit Verbindungsprüfung.
- **Update 1** (17.11.2026): Repo-Grundstruktur und Datenbank-Grundlage – Freigabeliste, Rollen, Profile, Protokoll, Pflicht zum Authenticator-Code.
