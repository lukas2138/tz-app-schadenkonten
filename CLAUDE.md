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

## Schnittstelle zur App Lagekarte (`tz-app-lagekarte`, Issue #13)

Wie in tz-app-memo und tz-app-kraefteuebersicht. Die Gegenstelle ist in der Lagekarte vorhanden (`src/einlesen.ts`, `src/kanal.ts`,
`src/bruecke.ts`, `src/kopplung.ts`). `LAGEKARTE_VORHANDEN` in `src/lagekarte.ts` steht auf `true`.

- Exportierte PDFs tragen `tz-schadenkonten.json` im selben Format (`pdfMitDaten` in `src/export.ts`, Issue #11); die Lagekarte liest sie über „⤒ Einlesen“.
- Knöpfe: „→ An Lagekarte übergeben“ = alle mit Inhalt, „→ Nur dieses an Lagekarte“ = nur das geöffnete.
- Daten der direkten Übergabe: **keine PDF**, sondern die Sicherungsdatei `{ format: 'tz-schadenkonten', version: 1, exportiert, konten: [Schadenkonto] }`
  als Bytes (nur Schadenkonten mit Inhalt). Die Lagekarte liest sie wie eine PDF (`ausBytes`) und zeichnet die Blätter selbst
  (`src/blatt.ts` der Lagekarte ist eine Kopie von `src/blatt.ts` hier, `src/quellen/konto.ts` eine Kopie von `src/typen.ts`).
  **Änderungen an `src/typen.ts` oder `src/blatt.ts` dort nachziehen.**
- Neuer Tab: `https://lagekarte.tz-lehrte.de/#schadenkonten-empfang`. Die Lagekarte meldet `{ art: 'tz-lagekarte-bereit' }` an
  `window.opener`, erhält `{ art: 'tz-schadenkonten', name, pdf }` und antwortet `{ art: 'tz-lagekarte-ergebnis', ok, text }`.
- Bereits geöffneter Tab: unsichtbares iframe `bruecke.html` der Lagekarte; Nachrichten `tz-lagekarte-suchen`, `tz-schadenkonten`.
- Anderes Gerät: `src/kopplung.ts`, `src/offline.ts`, `src/codeaustausch.ts` sind unverändert aus tz-app-lagekarte bzw.
  tz-app-kraefteuebersicht übernommen, `src/geraete.ts` bis auf den Speicherschlüssel. Diese Dateien in allen TZ-Apps gleich halten;
  `APP_NAME` nur hinten ergänzen (`offline.ts` überträgt die Stelle).
- Absender-Adressen, die die Lagekarte annimmt: `https://schadenkonto.tz-lehrte.de` und `https://lukas2138.github.io`.
