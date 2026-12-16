# Regeln für Änderungen an tz-app-schadenkonten

## Anleitung immer mitpflegen (verbindlich, Issue #8)

`anleitung.html` beschreibt die Nutzung und alle Möglichkeiten der App. **Bei jeder Änderung** an Funktionen,
Bedienung, Knopf- oder Feldbeschriftungen, Zeichenauswahl, Blatt-Layout, PDF-/Druckausgabe, Weitergabe, Sicherung/Einlesen
oder Verhalten **wird `anleitung.html` im selben Commit angepasst**. Die Anleitung darf nie etwas beschreiben, das es
nicht (mehr) gibt, und muss jede neue Funktion enthalten. Danach `README.md` auf Stimmigkeit prüfen.
`test/anleitung.test.ts` prüft, dass jeder Knopf aus `index.html` in der Anleitung vorkommt.

Ausnahme: rein interne Änderungen ohne sichtbare Auswirkung (Refactoring, Tests, Build).

## Weitere Arbeitsweise

- Vom Nutzer im Chat genannte Issues als GitHub-Issue im Repo anlegen und mit `Fixes #n` im Commit schließen.
- Sprache in Oberfläche, Anleitung, Commits und Issues: Deutsch.
- `npm run build` (Typprüfung + Tests + Build) muss vor dem Push durchlaufen.
- Blatt-Layout nach Vorlage „Lagekarte – Schadenskonto“ (Koordinaten in `src/blatt.ts`); Blatt, PDF und Ausdruck immer
  schwarz auf weiß, auch im dunklen Layout.
- Darstellung hell/dunkel wie tz-app-einsatztagebuch (`src/thema.ts`, Speicherschlüssel `tz-thema`, gleiche Farbpalette).

## Schnittstelle zur App Lagekarte (`tz-app-lagekarte`, Issue #11)

Aufbau wie in tz-app-memo, tz-app-kraefteuebersicht und tz-app-fuehrungsharke. Beide Seiten immer zusammen ändern.

- Jede exportierte PDF enthält `tz-schadenkonten.json`: `{ format: 'tz-schadenkonten', version: 1, exportiert, konten: [Schadenkonto] }` (wie die Sicherung als Datei).
  Die Lagekarte erkennt ein Schadenkonto an `id` wieder; der Marker bleibt dann an seiner Stelle.
- Neuer Tab: `https://lagekarte.tz-lehrte.de/#schadenkonten-empfang`, Nachricht `{ art: 'tz-schadenkonten', name, pdf }`. Offener Tab: `bruecke.html` der Lagekarte.
- Anderes Gerät: `schadenkonten` steht in `APP_NAME` (`src/kopplung.ts`) an vierter Stelle; `offline.ts` überträgt diese Stelle.
- Felder in `src/typen.ts` und das Blatt in `src/blatt.ts` gibt es als Kopie in der Lagekarte (`src/quellen/konto.ts`, `src/blatt.ts`). Änderungen dort nachziehen.
