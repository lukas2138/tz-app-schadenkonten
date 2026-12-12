// PDF-Export, QR-Code und Druck

import { blattSvg } from './blatt.js';
import { linkFuer } from './codec.js';

let schriftCache = null;

async function alsDataUrl(url) {
  const b = await (await fetch(url)).blob();
  return new Promise((ok, fehler) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = fehler;
    r.readAsDataURL(b);
  });
}

/** @font-face-Regeln mit eingebetteter Schrift – nötig, damit das Blatt als Bild korrekt gerendert wird. */
export async function schriftCss() {
  if (!schriftCache) {
    const [r, b] = await Promise.all([
      alsDataUrl('fonts/roboto-slab-latin-400-normal.woff2'),
      alsDataUrl('fonts/roboto-slab-latin-700-normal.woff2'),
    ]);
    schriftCache =
      `@font-face{font-family:'Roboto Slab';font-weight:400;src:url(${r}) format('woff2');}` +
      `@font-face{font-family:'Roboto Slab';font-weight:700;src:url(${b}) format('woff2');}`;
  }
  return schriftCache;
}

/** QR-Code als SVG-Bausteine {viewBox, inhalt}. */
export function qrBausteine(text) {
  const qr = window.qrcode(0, 'L');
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

export function qrSvg(text) {
  const b = qrBausteine(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.viewBox}" width="100%" height="100%">${b.inhalt}</svg>`;
}

async function svgZuCanvas(svg, pxBreite) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise((ok, fehler) => {
      img.onload = ok;
      img.onerror = () => fehler(new Error('Blatt konnte nicht gerendert werden.'));
      img.src = url;
    });
    if (img.decode) await img.decode().catch(() => {});
    const c = document.createElement('canvas');
    c.width = pxBreite;
    c.height = Math.round((pxBreite * 297) / 210);
    const ctx = c.getContext('2d');
    // Zweimal zeichnen: manche Browser laden eingebettete Schriften erst beim ersten Zeichnen.
    ctx.drawImage(img, 0, 0, c.width, c.height);
    await new Promise((r) => setTimeout(r, 60));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Erzeugt eine PDF (A4 hoch, eine Seite je Schadenkonto, 300 dpi). */
export async function pdfErzeugen(konten, { qrImPdf = false } = {}) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const css = await schriftCss();
  for (let i = 0; i < konten.length; i++) {
    const k = konten[i];
    const qr = qrImPdf ? qrBausteine(await linkFuer(k)) : null;
    const { svg } = await blattSvg(k, { schriftCss: css, qr });
    const c = await svgZuCanvas(svg, 2480);
    if (i > 0) doc.addPage('a4', 'portrait');
    doc.addImage(c.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  }
  doc.setProperties({ title: konten.length === 1 ? dateiName(konten[0]) : 'Schadenkonten', creator: 'TZ-App Schadenkonten' });
  return doc;
}

export function dateiName(k) {
  const teil = (s) =>
    String(s || '')
      .split(/\r?\n/)[0]
      .normalize('NFC')
      .replace(/[^\p{L}\p{N} ._-]+/gu, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 40);
  return ['Schadenkonto', teil(k.nr), teil(k.st)].filter(Boolean).join('_');
}

export function herunterladen(blob, name) {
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
