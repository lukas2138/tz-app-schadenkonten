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
