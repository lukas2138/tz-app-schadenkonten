# TZ-App Schadenkonten

Web-App zum Erstellen von **Schadenkonten** (Lagekarte, A4 hoch) mit taktischen Zeichen –
nach dem Mechanismus des [Einheiten-Erfassungsbogens](https://github.com/wattnpapa/erfassungsbogen):
alles läuft im Browser, kein Login, kein Server, keine Cloud.

**Aufruf:** https://lukas2138.github.io/tz-app-schadenkonten/

## Funktionen

- **Kopf wie Vorlage „Lagekarte – Schadenskonto“**: rotes Feld mit Kreis und **Nummer (Hochzählung)**,
  Felder *Schadenstelle* (2 Zeilen), *Einsatzleiter*, *Fm-Verbindung* – jeweils Freitext.
  Neue Schadenkonten bekommen automatisch die nächste freie Nummer (änderbar).
- **Startseite** (⌂ Start): öffnet jederzeit ein leeres Schadenkonto (ein vorhandenes leeres wird wiederverwendet).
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

Reine statische Seite ohne Build-Schritt – GitHub Pages liefert den `main`-Zweig direkt aus.

| Pfad | Inhalt |
|---|---|
| `index.html`, `css/app.css` | Oberfläche |
| `js/blatt.js` | erzeugt das A4-Blatt als SVG; Rahmen, Kreis und Beschriftungen mit den Originalkoordinaten der Vorlage |
| `js/codec.js` | Link-Kodierung (JSON → deflate-raw → base64url) |
| `js/speicher.js` | lokale Ablage, Sicherung |
| `js/export.js` | PDF (jsPDF), QR-Code (qrcode-generator) |
| `js/zeichen.js` | Zeichenkatalog, Einbetten der SVG-Zeichen |
| `zeichen/` | 888 taktische Zeichen als SVG + `index.json` |
| `sw.js`, `manifest.webmanifest` | Offline/PWA |

### Taktische Zeichen aktualisieren

Die Zeichen stammen aus [jonas-koeritz/Taktische-Zeichen](https://github.com/jonas-koeritz/Taktische-Zeichen)
(Generator: [taktische-zeichen.org](https://taktische-zeichen.org/)). Sie wurden aus den Jinja2-Vorlagen mit dem
Farbschema `themes/default.json` erzeugt; die in jedes Zeichen eingebettete Schrift wurde entfernt, die App lädt
Roboto Slab einmal zentral. Nicht übernommen: der Ordner `Schadenskonten` (Kartenzeichen).

Lokal testen: `python3 -m http.server` im Repository und `http://localhost:8000` öffnen.

## Lizenzen

- Taktische Zeichen: Jonas Köritz – Code CC BY 4.0, fertige Zeichen CC0 1.0 (`zeichen/LICENSE-Taktische-Zeichen.txt`)
- jsPDF: MIT (`vendor/LICENSE-jspdf.txt`)
- qrcode-generator (Kazuhiko Arase): MIT (Lizenzhinweis im Dateikopf von `vendor/qrcode.js`)
- Roboto Slab: Apache 2.0 bzw. SIL OFL über Fontsource (`fonts/LICENSE-RobotoSlab.txt`)
- Layout nach der Vorlage „lagekarte_schadenkonto_a4“ (u. a. veröffentlicht vom THW OV Neuhof)
