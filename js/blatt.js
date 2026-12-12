// Erzeugt das Schadenkonto als A4-SVG (210 × 297 mm).
// Rahmen, Feldaufteilung, roter Kreis und Beschriftungen sind 1:1 aus der Vorlage
// „lagekarte_schadenkonto_a4“ übernommen (Koordinaten aus dem PDF-Inhaltsstrom).

import { ladeSvg, zeichenInline, zeichenBox } from './zeichen.js';

const U = 0.12 * 25.4 / 72; // mm je Einheit des Vorlagen-PDFs
const GRAU = '#9a9a9a';
const SCHRIFT = "'Roboto Slab', 'DejaVu Serif', serif";

// Linien der Vorlage (x, y, Breite, Höhe) in Vorlagen-Einheiten (Ursprung unten links)
const LINIEN = [
  // Kopf
  [189, 6776.67, 4582, 4],
  [189, 5596.67, 4582, 4],
  [189, 5596.67, 4, 1184],
  [1370, 5596.67, 4, 1184],
  [4767, 5596.67, 4, 1184],
  [1374, 6478.67, 3393, 4],
  [1374, 6184.67, 3393, 4],
  [1374, 5890.67, 3393, 4],
  // Tabelle Schäden / Kräfte
  [189, 5477.67, 4582, 4],
  [189, 394.668, 4582, 4],
  [189, 394.668, 4, 5087],
  [2478, 394.668, 4, 5087],
  [4767, 394.668, 4, 5087],
];

// Bereiche in mm (aus den Linien abgeleitet)
const KOPF_X = 1374 * U; // Beginn der rechten Kopfspalte
const KOPF_BREITE = (4767 - 1374) * U;
const ZEILEN_OBEN = [6780.67, 6482.67, 6188.67, 5894.67].map((y) => 297 - y * U);
const ZEILEN_H = 294 * U;
const KREIS = { x: 782.5 * U, y: 297 - 6186.67 * U, r: 531.25 * U };
const SPALTEN = [
  { x: 193 * U, b: 2285 * U },
  { x: 2482 * U, b: 2285 * U },
];
const TAB_OBEN = 297 - 5477.67 * U;
const INHALT_OBEN = TAB_OBEN + 10; // unter der Überschrift
const INHALT_UNTEN = 297 - 398.668 * U - 1.5;

// ---------- Textmessung ----------
const messCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
function textBreite(text, groesseMm, fett) {
  const ctx = messCanvas.getContext('2d');
  ctx.font = `${fett ? 700 : 400} 100px 'Roboto Slab', serif`;
  return (ctx.measureText(text).width / 100) * groesseMm;
}

function umbrechen(text, groesse, breite, fett = false) {
  const zeilen = [];
  for (const absatz of String(text || '').split(/\r?\n/)) {
    const woerter = absatz.split(/\s+/).filter(Boolean);
    if (!woerter.length) {
      zeilen.push('');
      continue;
    }
    let z = '';
    for (let w of woerter) {
      // überlange Wörter hart trennen
      while (textBreite(w, groesse, fett) > breite && w.length > 1) {
        let i = w.length - 1;
        while (i > 1 && textBreite(w.slice(0, i), groesse, fett) > breite) i--;
        if (z) {
          zeilen.push(z);
          z = '';
        }
        zeilen.push(w.slice(0, i));
        w = w.slice(i);
      }
      const probe = z ? z + ' ' + w : w;
      if (textBreite(probe, groesse, fett) <= breite) z = probe;
      else {
        if (z) zeilen.push(z);
        z = w;
      }
    }
    zeilen.push(z);
  }
  while (zeilen.length && zeilen[zeilen.length - 1] === '') zeilen.pop();
  return zeilen;
}

/** Schriftgröße so weit verkleinern, dass der Text in die Breite passt. */
function passend(text, start, min, breite, fett = false) {
  let g = start;
  while (g > min && textBreite(text, g, fett) > breite) g -= 0.1;
  let t = text;
  if (textBreite(t, g, fett) > breite) {
    while (t.length > 1 && textBreite(t + '…', g, fett) > breite) t = t.slice(0, -1);
    t += '…';
  }
  return { t, g };
}

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r3 = (n) => Math.round(n * 1000) / 1000;

function text(x, y, groesse, inhalt, { fett = false, farbe = '#000', anker = 'start' } = {}) {
  return `<text x="${r3(x)}" y="${r3(y)}" font-family="${SCHRIFT}" font-size="${r3(groesse)}" font-weight="${
    fett ? 700 : 400
  }" fill="${farbe}" text-anchor="${anker}">${esc(inhalt)}</text>`;
}

/** Stärke nach Schreibweise F/UF/H=Gesamt; liefert {vorn: "0/1/8=", gesamt: "9"} oder null. */
export function staerkeTeile(st) {
  if (!st) return null;
  const [f, u, h] = st.map((v) => (v === '' || v == null ? '' : Number(v)));
  if (f === '' && u === '' && h === '') return null;
  const fz = f || 0, uz = u || 0, hz = h || 0;
  return { vorn: `${fz}/${uz}/${hz}=`, gesamt: String(fz + uz + hz) };
}

export function staerkeText(st) {
  const t = staerkeTeile(st);
  return t ? t.vorn + t.gesamt : '';
}

// ---------- Spalteninhalt ----------
function eintragMasse(e, S, spaltenBreite, mitStaerke, box) {
  const schrift = Math.min(4, Math.max(2.6, S * 0.16));
  const anzahlGr = Math.min(8, Math.max(3.5, S * 0.36));
  const stGr = Math.min(3.8, Math.max(2.4, S * 0.16));
  const anzahl = (e.n || '').toString().trim();
  const anzahlB = anzahl ? textBreite(anzahl, anzahlGr, true) + 2 : 0;
  const textX = 3 + S + 3 + anzahlB;
  const textBreiteMax = spaltenBreite - textX - 2.5;
  const tb = Math.max(10, textBreiteMax);
  const zeilen = [
    ...(e.f ? umbrechen(e.f, schrift, tb, true).map((t) => ({ t, fett: true })) : []),
    ...(e.t ? umbrechen(e.t, schrift, tb).map((t) => ({ t, fett: false })) : []),
  ];
  const st = mitStaerke ? staerkeTeile(e.st) : null;
  const vh = S * (box.y1 - box.y0); // sichtbare Höhe des Zeichens
  const zeichenH = vh + (st ? stGr * 1.5 : 0);
  const textH = zeilen.length * schrift * 1.25;
  return { schrift, anzahlGr, stGr, anzahl, anzahlB, textX, zeilen, st, vh, off: S * box.y0, h: Math.max(zeichenH, textH, S * 0.45) };
}

const ABSTAND = 4;

/** Verteilt die Einträge auf n Teilspalten; liefert die Startindizes oder null, wenn es nicht passt. */
function verteilen(masse, n, verfuegbar) {
  const starts = [0];
  let h = 0;
  for (let i = 0; i < masse.length; i++) {
    const add = (h ? ABSTAND : 0) + masse[i].h;
    if (h + add > verfuegbar) {
      if (starts.length >= n || masse[i].h > verfuegbar) return null;
      starts.push(i);
      h = masse[i].h;
    } else h += add;
  }
  return starts;
}

function layoutSpalte(eintraege, spaltenBreite, mitStaerke, boxen) {
  const verfuegbar = INHALT_UNTEN - INHALT_OBEN;
  // erst eine Teilspalte mit großen Zeichen, bei vielen Einträgen zwei Teilspalten
  for (const [n, sMax, sMin] of [[1, 34, 12], [2, 22, 7]]) {
    const b = spaltenBreite / n;
    for (let S = sMax; S >= sMin; S -= 0.5) {
      const masse = eintraege.map((e, i) => eintragMasse(e, S, b, mitStaerke, boxen[i]));
      const starts = verteilen(masse, n, verfuegbar);
      if (starts) return { S, masse, starts, b, ueberlauf: false };
    }
  }
  const S = 7, b = spaltenBreite / 2;
  const masse = eintraege.map((e, i) => eintragMasse(e, S, b, mitStaerke, boxen[i]));
  // so viele wie möglich, Rest abschneiden
  const starts = [0];
  let h = 0;
  for (let i = 0; i < masse.length; i++) {
    const add = (h ? ABSTAND : 0) + masse[i].h;
    if (h + add > verfuegbar && starts.length < 2) {
      starts.push(i);
      h = masse[i].h;
    } else h += add;
  }
  return { S, masse, starts, b, ueberlauf: true };
}

async function spalteSvg(eintraege, spalte, mitStaerke) {
  if (!eintraege || !eintraege.length) return { svg: '', ueberlauf: false };
  const boxen = await Promise.all(eintraege.map((e) => (e.z ? zeichenBox(e.z) : { y0: 0.25, y1: 0.75 })));
  const { S, masse, starts, b, ueberlauf } = layoutSpalte(eintraege, spalte.b, mitStaerke, boxen);
  const teile = [];
  let y = INHALT_OBEN;
  let xs = spalte.x;
  for (let i = 0; i < eintraege.length; i++) {
    const tsp = starts.indexOf(i);
    if (tsp > 0) {
      xs = spalte.x + b * tsp;
      y = INHALT_OBEN;
    }
    const e = eintraege[i];
    const m = masse[i];
    if (y + m.vh > INHALT_UNTEN + 0.5) continue;
    const x0 = xs + 3;
    if (e.z) {
      try {
        const svg = await ladeSvg(e.z);
        teile.push(zeichenInline(svg, x0, y - m.off, S));
      } catch {
        teile.push(`<rect x="${r3(x0)}" y="${r3(y)}" width="${r3(S)}" height="${r3(m.vh)}" fill="none" stroke="#c00" stroke-dasharray="1 1" stroke-width="0.3"/>`);
      }
    }
    // Stärkeangabe unter dem Zeichen: F/UF/H=Gesamt, Gesamt unterstrichen
    if (m.st) {
      const wv = textBreite(m.st.vorn, m.stGr), wg = textBreite(m.st.gesamt, m.stGr);
      const xs0 = x0 + S / 2 - (wv + wg) / 2;
      const by = y + m.vh + m.stGr * 1.15;
      teile.push(text(xs0, by, m.stGr, m.st.vorn));
      teile.push(text(xs0 + wv, by, m.stGr, m.st.gesamt));
      const ly = by + m.stGr * 0.18;
      teile.push(`<line x1="${r3(xs0 + wv)}" y1="${r3(ly)}" x2="${r3(xs0 + wv + wg)}" y2="${r3(ly)}" stroke="#000" stroke-width="${r3(m.stGr * 0.08)}"/>`);
    }
    if (m.anzahl) teile.push(text(x0 + S + 3, y + m.vh / 2 + m.anzahlGr * 0.36, m.anzahlGr, m.anzahl, { fett: true }));
    if (m.zeilen.length) {
      const blockH = m.zeilen.length * m.schrift * 1.25;
      let ty = y + Math.max(0, (m.vh - blockH) / 2) + m.schrift * 0.95;
      for (const z of m.zeilen) {
        if (ty > INHALT_UNTEN) break;
        teile.push(text(xs + m.textX, ty, m.schrift, z.t, { fett: z.fett }));
        ty += m.schrift * 1.25;
      }
    }
    y += m.h + ABSTAND;
  }
  return { svg: teile.join(''), ueberlauf };
}

// ---------- Gesamtblatt ----------
/**
 * @param {object} k Schadenkonto
 * @param {{schriftCss?: string, qr?: string}} opt  schriftCss: @font-face-Regeln (für Export), qr: SVG-Pfad des QR-Codes
 */
export async function blattSvg(k, opt = {}) {
  const t = [];
  t.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="210mm" height="297mm" viewBox="0 0 210 297">`
  );
  if (opt.schriftCss) t.push(`<defs><style>${opt.schriftCss}</style></defs>`);
  t.push('<rect x="0" y="0" width="210" height="297" fill="#fff"/>');

  // Vorlage (Originalkoordinaten)
  t.push(`<g transform="matrix(${U},0,0,${-U},0,297)">`);
  t.push('<rect x="193" y="5601.67" width="1177" height="1175" fill="#ff0000"/>');
  t.push('<circle cx="782.5" cy="6186.67" r="531.25" fill="#ff0000" stroke="#000" stroke-width="33.3333"/>');
  for (const [x, y, w, h] of LINIEN) t.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000"/>`);
  t.push('</g>');

  // Feldbeschriftungen der Vorlage (14 pt, grau)
  const lg = 14.04 * 25.4 / 72;
  const lx = 170.04 * 25.4 / 72;
  t.push(text(lx, 297 - 799.88 * 25.4 / 72, lg, 'Schadenstelle', { fett: true, farbe: GRAU }));
  t.push(text(lx, 297 - 728.84 * 25.4 / 72, lg, 'Einsatzleiter', { fett: true, farbe: GRAU }));
  t.push(text(lx, 297 - 693.56 * 25.4 / 72, lg, 'Fm-Verbindung', { fett: true, farbe: GRAU }));

  // Spaltenüberschriften (18 pt)
  const hg = 18 * 25.4 / 72;
  const hy = 297 - 640.04 * 25.4 / 72;
  t.push(text(SPALTEN[0].x + SPALTEN[0].b / 2, hy, hg, 'Schäden', { fett: true, anker: 'middle' }));
  t.push(text(SPALTEN[1].x + SPALTEN[1].b / 2, hy, hg, 'Kräfte', { fett: true, anker: 'middle' }));

  // Nummer im Kreis
  const nr = String(k.nr ?? '').trim();
  if (nr) {
    const maxB = KREIS.r * 1.55;
    const { t: nt, g } = passend(nr, nr.length <= 2 ? 26 : 20, 6, maxB, true);
    t.push(text(KREIS.x, KREIS.y + g * 0.36, g, nt, { fett: true, farbe: '#fff', anker: 'middle' }));
  }

  // Kopffelder (Freitext)
  const vx = lx;
  const vb = KOPF_X + KOPF_BREITE - vx - 2;
  const wert = (s, yOben) => {
    if (!s) return;
    const { t: tt, g } = passend(s, 4.2, 2.8, vb);
    t.push(text(vx, yOben + 10.2, g, tt));
  };
  // Schadenstelle: erste Zeile im beschrifteten Feld, Rest im Feld darunter
  const st = String(k.st || '').split(/\r?\n/);
  // zu lange erste Zeile läuft ins Feld darunter weiter
  const erste = umbrechen(st[0] || '', 4.2, vb);
  const z1 = erste[0] || '';
  const rest = [erste.slice(1).join(' '), ...st.slice(1)].join(' ').trim();
  wert(z1, ZEILEN_OBEN[0]);
  if (rest) {
    const zeilen = umbrechen(rest, 4.2, vb);
    if (zeilen.length <= 1) {
      t.push(text(vx, ZEILEN_OBEN[1] + ZEILEN_H / 2 + 1.5, 4.2, zeilen[0] || ''));
    } else {
      const zz = umbrechen(rest, 3.4, vb).slice(0, 2);
      if (umbrechen(rest, 3.4, vb).length > 2) zz[1] = passend(zz[1] + '…', 3.4, 3.4, vb).t;
      t.push(text(vx, ZEILEN_OBEN[1] + 5.0, 3.4, zz[0]));
      t.push(text(vx, ZEILEN_OBEN[1] + 9.6, 3.4, zz[1]));
    }
  }
  wert(k.el, ZEILEN_OBEN[2]);
  wert(k.fm, ZEILEN_OBEN[3]);

  const s = await spalteSvg(k.s, SPALTEN[0], false);
  const kr = await spalteSvg(k.k, SPALTEN[1], true);
  t.push(s.svg, kr.svg);

  if (opt.qr) {
    // optional: QR-Code für den erneuten Aufruf im unteren Rand (außerhalb der Vorlagenfelder)
    const g = 14;
    t.push(`<svg x="${210 - 8 - g}" y="${297 - g - 1}" width="${g}" height="${g}" viewBox="${opt.qr.viewBox}">${opt.qr.inhalt}</svg>`);
  }

  t.push('</svg>');
  return { svg: t.join(''), ueberlauf: s.ueberlauf || kr.ueberlauf };
}
