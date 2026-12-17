// PDF-Export, QR-Code und Datei-Download

import { jsPDF } from 'jspdf';
import qrcode from 'qrcode-generator';
import { blattSvg } from './blatt';
import { linkFuer } from './codec';
import { datenEinbetten } from './pdfdaten';
import type { QrBausteine, Schadenkonto } from './typen';
import schrift400 from './assets/fonts/roboto-slab-latin-400-normal.woff2?url';
import schrift700 from './assets/fonts/roboto-slab-latin-700-normal.woff2?url';

let schriftCache: string | null = null;

async function alsDataUrl(url: string): Promise<string> {
  const b = await (await fetch(url)).blob();
  return new Promise((ok, fehler) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fehler(r.error);
    r.readAsDataURL(b);
  });
}

/** @font-face-Regeln mit eingebetteter Schrift – nötig, damit das Blatt als Bild korrekt gerendert wird. */
export async function schriftCss(): Promise<string> {
  if (!schriftCache) {
    const [r, b] = await Promise.all([alsDataUrl(schrift400), alsDataUrl(schrift700)]);
    schriftCache =
      `@font-face{font-family:'Roboto Slab';font-weight:400;src:url(${r}) format('woff2');}` +
      `@font-face{font-family:'Roboto Slab';font-weight:700;src:url(${b}) format('woff2');}`;
  }
  return schriftCache;
}

/** QR-Code als SVG-Bausteine. */
export function qrBausteine(text: string): QrBausteine {
  const qr = qrcode(0, 'L');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const rand = 2;
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) d += `M${x + rand},${y + rand}h1v1h-1z`;
    }
  }
  const g = n + rand * 2;
  return {
    viewBox: `0 0 ${g} ${g}`,
    inhalt: `<rect width="${g}" height="${g}" fill="#fff"/><path d="${d}" fill="#000" shape-rendering="crispEdges"/>`,
  };
}

/**
 * QR-Code als SVG. Ohne px: füllt den Container (Anzeige).
 * Mit px: feste Pixelgröße – nötig zum Zeichnen auf ein Canvas, weil Firefox SVG-Bilder
 * ohne feste Größe nicht auf ein Canvas zeichnen kann.
 */
export function qrSvg(text: string, px?: number): string {
  const b = qrBausteine(text);
  const groesse = px ? `width="${px}" height="${px}"` : 'width="100%" height="100%"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.viewBox}" ${groesse}>${b.inhalt}</svg>`;
}

const warte = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function svgZuCanvas(svg: string, pxBreite: number): Promise<HTMLCanvasElement> {
  const pxHoehe = Math.round((pxBreite * 297) / 210);
  // feste Pixelgröße statt mm: zuverlässig in allen Browsern (u. a. Firefox) beim Zeichnen auf ein Canvas
  const svgPx = svg.replace('width="210mm" height="297mm"', `width="${pxBreite}" height="${pxHoehe}"`);
  const url = URL.createObjectURL(new Blob([svgPx], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fehler) => {
      img.onload = () => ok();
      img.onerror = () => fehler(new Error('Blatt konnte nicht gerendert werden.'));
      img.src = url;
    });
    await img.decode().catch(() => undefined);
    const c = document.createElement('canvas');
    c.width = pxBreite;
    c.height = pxHoehe;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas wird nicht unterstützt.');
    // Zweimal zeichnen: manche Browser laden eingebettete Schriften erst beim ersten Zeichnen.
    ctx.drawImage(img, 0, 0, c.width, c.height);
    await warte(60);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Name der in die PDF eingebetteten Datei; Inhalt wie die Sicherung als Datei */
export const PDF_DATEN_KONTEN = 'tz-schadenkonten.json';

/** Schadenkonten als JSON: Sicherungsformat, auch in der PDF und bei der Übergabe an die Lagekarte */
export const kontenJson = (konten: Schadenkonto[], zeit = new Date()): string =>
  JSON.stringify({ format: 'tz-schadenkonten', version: 1, exportiert: zeit.toISOString(), konten });

/**
 * PDF mit den Schadenkonten als eingebetteter Datei (Issue #11). So ist sie Ausdruck und Datenträger zugleich und lässt sich
 * hier über „Datei einlesen“ und in der Lagekarte wieder einlesen.
 */
export async function pdfMitDaten(konten: Schadenkonto[], o: { qrImPdf?: boolean } = {}): Promise<Uint8Array> {
  const roh = (await pdfErzeugen(konten, o)).output('arraybuffer');
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(roh, { updateMetadata: false });
  const jetzt = new Date();
  await datenEinbetten(doc, kontenJson(konten, jetzt), jetzt, PDF_DATEN_KONTEN);
  return doc.save();
}

/** Erzeugt die Seiten der PDF (A4 hoch, eine Seite je Schadenkonto, 300 dpi). */
async function pdfErzeugen(konten: Schadenkonto[], { qrImPdf = false } = {}): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const css = await schriftCss();
  for (const [i, k] of konten.entries()) {
    const qr = qrImPdf ? qrBausteine(await linkFuer(k)) : null;
    const { svg } = await blattSvg(k, { schriftCss: css, qr });
    const c = await svgZuCanvas(svg, 2480);
    if (i > 0) doc.addPage('a4', 'portrait');
    doc.addImage(c.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  }
  const erstes = konten[0];
  doc.setProperties({
    title: konten.length === 1 && erstes ? dateiName(erstes) : 'Schadenkonten',
    creator: 'TZ-App Schadenkonten',
  });
  return doc;
}

export function dateiName(k: Schadenkonto): string {
  const teil = (s: string): string =>
    (s.split(/\r?\n/)[0] ?? '')
      .normalize('NFC')
      .replace(/[^\p{L}\p{N} ._-]+/gu, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 40);
  return ['Schadenkonto', teil(k.nr), teil(k.st)].filter(Boolean).join('_');
}

export function herunterladen(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

/** Zeichnet einen QR-Code (SVG-Text) scharf auf eine Leinwand. */
async function qrLeinwand(svgText: string, px: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas wird nicht unterstützt.');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, px, px);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Speichert einen QR-Code als PNG-Datei. */
export async function qrPngSpeichern(link: string, name: string): Promise<void> {
  const c = await qrLeinwand(qrSvg(link, 1024), 1024);
  await new Promise<void>((ok) =>
    c.toBlob((b) => {
      if (b) herunterladen(b, name);
      ok();
    }, 'image/png')
  );
}

/** PDF mit einem Sicherungs-QR-Code je Seite (zum Ausdrucken und späteren Einlesen). */
export async function qrSicherungPdf(codes: { link: string; anzahl: number }[]): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const stand = new Date().toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  const gesamt = codes.reduce((a, c) => a + c.anzahl, 0);
  for (const [i, c] of codes.entries()) {
    if (i > 0) doc.addPage('a4', 'portrait');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Schadenkonten – Sicherung', 105, 25, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.text(`Code ${i + 1} von ${codes.length} · enthält ${c.anzahl} von ${gesamt} Schadenkonten · Stand ${stand}`, 105, 34, {
      align: 'center',
    });
    const leinwand = await qrLeinwand(qrSvg(c.link, 1600), 1600);
    doc.addImage(leinwand.toDataURL('image/png'), 'PNG', 30, 45, 150, 150, undefined, 'FAST');
    doc.setFontSize(10);
    doc.text(
      doc.splitTextToSize(
        'Einlesen: In der App „Schadenkonten“ unter „Sicherung“ auf „QR-Code einlesen“ tippen und alle Codes nacheinander scannen. ' +
          'Schadenkonten mit gleicher Kennung werden wiederhergestellt, alle anderen zusätzlich angelegt.',
        150
      ) as string[],
      30,
      210
    );
  }
  doc.setProperties({ title: 'Schadenkonten – Sicherung (QR-Codes)', creator: 'TZ-App Schadenkonten' });
  return doc;
}
