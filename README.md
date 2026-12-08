# Daily Task

Wochen-/Tagesplaner mit wiederkehrenden Aufgaben pro Wochentag, einmaligen Zusätzen,
Soll/Ist-Zeittracking und Wochenrückblick. Statisch (HTML/CSS/JS, kein Build-Schritt),
gehostet auf GitHub Pages, Daten in Firebase Firestore.

## Einmalige Einrichtung (nur jetzt nötig)

1. **Firestore aktivieren**: https://console.firebase.google.com/project/daily-task-mp/firestore
   → "Datenbank erstellen" → Produktionsmodus → Region `eur3` (oder beliebig) → Erstellen.
2. **Email/Passwort-Login aktivieren**: https://console.firebase.google.com/project/daily-task-mp/authentication/providers
   → "Email/Passwort" → aktivieren → Speichern.
3. Danach einmal auf der App auf **„Passwort vergessen?“** klicken (mit deiner Email),
   die Mail öffnen und ein Passwort setzen. Das Konto wurde vorab für
   `melvin.pittner@gmail.com` angelegt, damit niemand sonst sich registrieren kann.
4. Sicherheitsregeln deployen: `firebase deploy --only firestore:rules`

## Features

- **Heute**: Alle Aufgaben (aus Vorlagen + Zusätzen) und Termine des gewählten Tages,
  abhakbar (✓ erledigt / ✗ verpasst), mit Ist-Zeit-Eingabe bei Zeittracking-Aufgaben.
- **Woche**: 7-Tage-Übersicht mit Fortschritt pro Tag.
- **Vorlagen**: Wiederkehrende Standard-Aufgaben pro Wochentag (Zeit, Titel, optionale
  geplante Dauer) – erscheinen automatisch jede Woche an diesem Wochentag.
- **Rückblick**: Wochenstatistik (erledigt/verpasst, Ist- vs. Plan-Zeit) zum Auswerten.

Zusätzliche, einmalige Aufgaben für einen bestimmten Tag (z. B. "nur diesen Mittwoch
auch Auto tanken") lassen sich beliebig im Voraus über "+ Aufgabe für diesen Tag" anlegen,
ohne die Vorlage zu verändern.

## Auf dem iPhone nutzen

Safari öffnen → Seite laden → Teilen-Symbol → "Zum Home-Bildschirm" → App startet
wie eine native App (eigenes Icon, kein Browser-Rahmen).
