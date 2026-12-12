// Katalog und Laden der taktischen Zeichen (Quelle: github.com/jonas-koeritz/Taktische-Zeichen)

let katalog = null;
const svgCache = new Map();
let prefixZaehler = 0;

// Spalte „Schäden“: nur diese Kategorien
export const KATEGORIEN_SCHAEDEN = ['Personen', 'Schäden', 'Gefahren', 'Gebäude', 'Maßnahmen', 'Sonstiges'];

// aus „Personen“ nur die betroffenen Personen, keine Führungspersonen/Funktionen
export const SCHAEDEN_PERSONEN = [
  'Personen/Person',
  'Personen/Verletzte_Person',
  'Personen/Verschüttete_Person',
  'Personen/Vermisste_Person',
  'Personen/Tote_Person',
  'Personen/Gerettete_Person',
  'Personen/Zu_transportierende_Person',
  'Personen/Transportierte_Person',
];

/** Darf das Zeichen in dieser Spalte angeboten werden? (zusätzlich zur Kategorie) */
export function zeichenErlaubt(spalte, z) {
  if (spalte === 's' && z.k === 'Personen') return SCHAEDEN_PERSONEN.includes(z.id);
  return true;
}

// Spalte „Kräfte“: alles außer Schäden, Gefahren, Gebäude, Maßnahmen.
// Die ersten Einträge stehen oben in der Auswahl, der Rest folgt unter „Weitere“.
export const KATEGORIEN_KRAEFTE_OBEN = [
  'THW_Einheiten', 'THW_Fahrzeuge', 'THW_Personen', 'Feuerwehr_Einheiten', 'Feuerwehr_Fahrzeuge',
  'Feuerwehr_Personen', 'Rettungswesen_Einheiten', 'Rettungswesen_Fahrzeuge', 'Rettungswesen_Personen',
  'Katastrophenschutz_Einheiten', 'Katastrophenschutz_Fahrzeuge', 'Polizei_Einheiten', 'Polizei_Fahrzeuge',
  'Führungsstellen', 'Einheiten', 'Fahrzeuge', 'Personen',
];
export const KATEGORIEN_KRAEFTE_AUSGESCHLOSSEN = ['Schäden', 'Gefahren', 'Gebäude', 'Maßnahmen'];

/** Erlaubte Kategorien einer Spalte: {oben: [...], weitere: [...]} */
export function kategorienFuer(spalte, alleKat) {
  if (spalte === 's') return { oben: KATEGORIEN_SCHAEDEN.filter((k) => alleKat.includes(k)), weitere: [] };
  const oben = KATEGORIEN_KRAEFTE_OBEN.filter((k) => alleKat.includes(k));
  const weitere = alleKat
    .filter((k) => !oben.includes(k) && !KATEGORIEN_KRAEFTE_AUSGESCHLOSSEN.includes(k))
    .sort((a, b) => a.localeCompare(b, 'de'));
  return { oben, weitere };
}

/** Einheit (taktische Formation) → Funkrufname möglich */
export function istEinheit(id) {
  const k = String(id || '').split('/')[0];
  return k === 'Einheiten' || k.endsWith('_Einheiten');
}

export function kategorieName(k, spalte) {
  if (spalte === 's' && k === 'Personen') return 'Personen (betroffene)';
  return k.replace(/_/g, ' – ');
}

export function zeichenUrl(id) {
  return 'zeichen/' + id.split('/').map(encodeURIComponent).join('/') + '.svg';
}

export async function ladeKatalog() {
  if (!katalog) {
    const r = await fetch('zeichen/index.json');
    katalog = await r.json();
  }
  return katalog;
}

export function zeichenName(id) {
  const z = katalog && katalog.find((e) => e.id === id);
  return z ? z.n : id.split('/').pop().replace(/_/g, ' ');
}

export async function ladeSvg(id) {
  if (svgCache.has(id)) return svgCache.get(id);
  const p = fetch(zeichenUrl(id)).then((r) => {
    if (!r.ok) throw new Error('Zeichen nicht gefunden: ' + id);
    return r.text();
  });
  svgCache.set(id, p);
  try {
    return await p;
  } catch (e) {
    svgCache.delete(id);
    throw e;
  }
}

/** Liefert das Zeichen als eingebettetes <svg>-Element (String) an Position x,y mit Größe s (mm). */
export function zeichenInline(svgText, x, y, s) {
  const pre = 'z' + (++prefixZaehler) + '-';
  const m = svgText.match(/<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
  if (!m) return '';
  let inhalt = m[2].replace(/<title>[\s\S]*?<\/title>/g, '');
  inhalt = inhalt
    .replace(/\sid="([^"]+)"/g, (_, i) => ` id="${pre}${i}"`)
    .replace(/url\(#([^)]+)\)/g, (_, i) => `url(#${pre}${i})`)
    .replace(/(xlink:)?href="#([^"]+)"/g, (_, x1, i) => `${x1 || ''}href="#${pre}${i}"`);
  return `<svg x="${f(x)}" y="${f(y)}" width="${f(s)}" height="${f(s)}" viewBox="${m[1]}" overflow="visible">${inhalt}</svg>`;
}

const boxCache = new Map();
let messSvg = null;

/** Sichtbarer Bereich des Zeichens als Anteil der Kantenlänge {y0, y1} – für die Lage der Stärkeangabe. */
export async function zeichenBox(id) {
  if (boxCache.has(id)) return boxCache.get(id);
  let box = { y0: 0, y1: 1 };
  try {
    const svg = await ladeSvg(id);
    if (!messSvg) {
      messSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      messSvg.setAttribute('width', '256');
      messSvg.setAttribute('height', '256');
      messSvg.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden';
      document.body.appendChild(messSvg);
    }
    messSvg.innerHTML = `<g>${zeichenInline(svg, 0, 0, 256)}</g>`;
    const b = messSvg.firstElementChild.getBBox();
    if (b.height > 0) box = { y0: Math.max(0, b.y / 256), y1: Math.min(1, (b.y + b.height) / 256) };
  } catch {
    /* Standardbox */
  }
  boxCache.set(id, box);
  return box;
}

function f(n) {
  return Math.round(n * 1000) / 1000;
}
