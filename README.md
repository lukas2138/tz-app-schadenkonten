# TZ-App Schadenkonten

Web-App zum Erstellen von **Schadenkonten** (Lagekarte, A4 hoch) mit taktischen Zeichen –
nach dem Mechanismus des [Einheiten-Erfassungsbogens](https://github.com/wattnpapa/erfassungsbogen):
alles läuft im Browser, kein Login, kein Server, keine Cloud.

**Aufruf:** https://lukas2138.github.io/tz-app-schadenkonten/

## Funktionen

- **Kopf wie Vorlage „Lagekarte – Schadenskonto“**: rotes Feld mit Kreis und **Nummer (Hochzählung)**,
  Felder *Schadenstelle* (2 Zeilen), *Einsatzleiter*, *Fm-Verbindung* – jeweils Freitext.
  Neue Schadenkonten bekommen automatisch die nächste freie Nummer (änderbar).
- **Start** (⌂): löscht nach Rückfrage alle bisherigen Schadenkonten auf dem Gerät und beginnt mit einem leeren Schadenkonto Nr. 1.
- **Spalten „Schäden“ und „Kräfte“** mit taktischen Zeichen, per Suche und Kategorie zusammenklicken.
  - Schäden: Kategorien Schäden, Gefahren, Gebäude, Maßnahmen, Sonstiges sowie aus „Personen“ nur betroffene
    Personen (Person, Verletzte, Verschüttete, Vermisste, Tote, Gerettete, Zu transportierende, Transportierte)
  - Kräfte: alle Kategorien außer Schäden, Gefahren, Gebäude, Maßnahmen
  - je Zeichen **Anzahl** und **Freitext**
  - bei Kräften zusätzlich **Stärke nach DV 102**: Führer / Unterführer / Helfer, die Gesamtstärke
    wird berechnet und unter dem Zeichen als `F/UF/H=Gesamt` ausgegeben, die Gesamtstärke unterstrichen
  - bei Einheiten zusätzlich **Funkrufname** (fett neben dem Zeichen)
  - Zeichengröße passt sich automatisch an; bei vielen Einträgen zweispaltig
- **Lokale Ablage** im Browser (localStorage), Liste aller Schadenkonten, Duplizieren, Löschen
- **PDF-Export** (A4, 300 dpi) – einzeln oder alle Schadenkonten in einer PDF;
  optional mit QR-Code unten rechts
- **Drucken** über den Browser (A4, randlos; „Als PDF speichern“ liefert eine Vektor-PDF)
- **Link & QR-Code**: enthält das komplette Schadenkonto (komprimiert hinter `#k=`).
  Der Teil hinter `#` wird vom Browser nicht an den Server gesendet. Beim Öffnen wird das
  Schadenkonto in die lokale Liste übernommen.
- **Sicherung** aller Schadenkonten als JSON speichern und wieder einlesen
- **Offline-fähig** (Service Worker), installierbar als PWA

## Aufbau

TypeScript (strict) mit [Vite](https://vite.dev/). GitHub Actions baut bei jedem Push auf `main`
und veröffentlicht `dist/` auf GitHub Pages (`.github/workflows/pages.yml`).
In den Repository-Einstellungen muss unter *Settings → Pages → Source* „GitHub Actions“ gewählt sein.

| Pfad | Inhalt |
|---|---|
| `index.html`, `src/style.css` | Oberfläche |
| `impressum.html` | Impressum |
| `src/main.ts` | Bedienung, Zeichenauswahl, Liste |
| `src/blatt.ts` | erzeugt das A4-Blatt als SVG; Rahmen, Kreis und Beschriftungen mit den Originalkoordinaten der Vorlage |
| `src/typen.ts` | Datentypen und Normalisierung gespeicherter/importierter Daten |
| `src/codec.ts` | Link-Kodierung (JSON → deflate-raw → base64url) |
| `src/speicher.ts` | lokale Ablage, Sicherung |
| `src/export.ts` | PDF (jsPDF), QR-Code (qrcode-generator) |
| `src/zeichen.ts` | Zeichenkatalog, erlaubte Kategorien je Spalte, Einbetten der SVG-Zeichen |
| `public/zeichen/` | 888 taktische Zeichen als SVG + `index.json` |
| `public/sw.js`, `public/manifest.webmanifest` | Offline/PWA |

### Entwickeln

```bash
npm ci
npm run dev        # Entwicklungsserver
npm run typecheck  # nur Typprüfung
npm run build      # Typprüfung + Build nach dist/
npm run preview    # gebaute Fassung lokal ansehen
```

### Taktische Zeichen aktualisieren

Die Zeichen stammen aus [jonas-koeritz/Taktische-Zeichen](https://github.com/jonas-koeritz/Taktische-Zeichen)
(Generator: [taktische-zeichen.org](https://taktische-zeichen.org/)). Sie wurden aus den Jinja2-Vorlagen mit dem
Farbschema `themes/default.json` erzeugt; die in jedes Zeichen eingebettete Schrift wurde entfernt, die App lädt
Roboto Slab einmal zentral. Nicht übernommen: der Ordner `Schadenskonten` (Kartenzeichen).

## Lizenzen

- Taktische Zeichen: Jonas Köritz – Code CC BY 4.0, fertige Zeichen CC0 1.0 (`public/zeichen/LICENSE-Taktische-Zeichen.txt`)
- jsPDF: MIT (npm-Paket `jspdf`)
- qrcode-generator (Kazuhiko Arase): MIT (npm-Paket `qrcode-generator`)
- Roboto Slab: über Fontsource (`src/assets/fonts/LICENSE-RobotoSlab.txt`)
- Layout nach der Vorlage „lagekarte_schadenkonto_a4“ (u. a. veröffentlicht vom THW OV Neuhof)
