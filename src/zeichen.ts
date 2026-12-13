// Katalog und Laden der taktischen Zeichen (Quelle: github.com/jonas-koeritz/Taktische-Zeichen)

import type { Spalte, Zeichen, ZeichenBox } from './typen';

const BASIS = import.meta.env.BASE_URL;

let katalog: Zeichen[] | null = null;
const svgCache = new Map<string, Promise<string>>();
let prefixZaehler = 0;

/** Spalte „Schäden“: nur diese Kategorien */
export const KATEGORIEN_SCHAEDEN: readonly string[] = ['Personen', 'Schäden', 'Gefahren', 'Gebäude', 'Maßnahmen', 'Sonstiges'];

/** Aus „Personen“ nur die betroffenen Personen, keine Führungspersonen/Funktionen */
export const SCHAEDEN_PERSONEN: readonly string[] = [
  'Personen/Person',
  'Personen/Verletzte_Person',
  'Personen/Verschüttete_Person',
  'Personen/Vermisste_Person',
  'Personen/Tote_Person',
  'Personen/Gerettete_Person',
  'Personen/Zu_transportierende_Person',
  'Personen/Transportierte_Person',
];

/** Spalte „Kräfte“: oben angebotene Kategorien; der Rest folgt unter „Weitere“. */
export const KATEGORIEN_KRAEFTE_OBEN: readonly string[] = [
  'THW_Einheiten', 'THW_Fahrzeuge', 'THW_Personen', 'Feuerwehr_Einheiten', 'Feuerwehr_Fahrzeuge',
  'Feuerwehr_Personen', 'Rettungswesen_Einheiten', 'Rettungswesen_Fahrzeuge', 'Rettungswesen_Personen',
  'Katastrophenschutz_Einheiten', 'Katastrophenschutz_Fahrzeuge', 'Polizei_Einheiten', 'Polizei_Fahrzeuge',
  'Führungsstellen', 'Einheiten', 'Fahrzeuge', 'Personen',
];

/** Spalte „Kräfte“: nicht angebotene Kategorien */
export const KATEGORIEN_KRAEFTE_AUSGESCHLOSSEN: readonly string[] = ['Schäden', 'Gefahren', 'Gebäude', 'Maßnahmen'];

/** Darf das Zeichen in dieser Spalte angeboten werden? (zusätzlich zur Kategorie) */
export function zeichenErlaubt(spalte: Spalte, z: Zeichen): boolean {
  if (spalte === 's' && z.k === 'Personen') return SCHAEDEN_PERSONEN.includes(z.id);
  return true;
}

/** Erlaubte Kategorien einer Spalte */
export function kategorienFuer(spalte: Spalte, alleKat: string[]): { oben: string[]; weitere: string[] } {
  if (spalte === 's') return { oben: KATEGORIEN_SCHAEDEN.filter((k) => alleKat.includes(k)), weitere: [] };
  const oben = KATEGORIEN_KRAEFTE_OBEN.filter((k) => alleKat.includes(k));
  const weitere = alleKat
    .filter((k) => !oben.includes(k) && !KATEGORIEN_KRAEFTE_AUSGESCHLOSSEN.includes(k))
    .sort((a, b) => a.localeCompare(b, 'de'));
  return { oben, weitere };
}

/** Einheit (taktische Formation) → Funkrufname möglich */
export function istEinheit(id: string): boolean {
  const k = id.split('/')[0] ?? '';
  return k === 'Einheiten' || k.endsWith('_Einheiten');
}

export function kategorieName(k: string, spalte?: Spalte): string {
  if (spalte === 's' && k === 'Personen') return 'Personen (betroffene)';
  return k.replace(/_/g, ' – ');
}

export function zeichenUrl(id: string): string {
  return BASIS + 'zeichen/' + id.split('/').map(encodeURIComponent).join('/') + '.svg';
}

export async function ladeKatalog(): Promise<Zeichen[]> {
  if (!katalog) {
    const r = await fetch(BASIS + 'zeichen/index.json');
    katalog = (await r.json()) as Zeichen[];
  }
  return katalog;
}

export function zeichenName(id: string): string {
  const z = katalog?.find((e) => e.id === id);
  return z ? z.n : (id.split('/').pop() ?? id).replace(/_/g, ' ');
}

export async function ladeSvg(id: string): Promise<string> {
  const vorhanden = svgCache.get(id);
  if (vorhanden) return vorhanden;
  // nur Zeichen aus dem eigenen Katalog laden – Kennungen können aus fremden Links/QR-Codes stammen
  const p = ladeKatalog().then(async (kat) => {
    if (!kat.some((z) => z.id === id)) throw new Error('Unbekanntes Zeichen: ' + id);
    const r = await fetch(zeichenUrl(id));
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
export function zeichenInline(svgText: string, x: number, y: number, s: number): string {
  const pre = 'z' + ++prefixZaehler + '-';
  const m = svgText.match(/<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/);
  if (!m || m[1] === undefined || m[2] === undefined) return '';
  const inhalt = m[2]
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/\sid="([^"]+)"/g, (_: string, i: string) => ` id="${pre}${i}"`)
    .replace(/url\(#([^)]+)\)/g, (_: string, i: string) => `url(#${pre}${i})`)
    .replace(/(xlink:)?href="#([^"]+)"/g, (_: string, x1: string | undefined, i: string) => `${x1 ?? ''}href="#${pre}${i}"`);
  return `<svg x="${r3(x)}" y="${r3(y)}" width="${r3(s)}" height="${r3(s)}" viewBox="${m[1]}" overflow="visible">${inhalt}</svg>`;
}

const boxCache = new Map<string, ZeichenBox>();
let messSvg: SVGSVGElement | null = null;

/** Sichtbarer Bereich des Zeichens – für die Lage der Stärkeangabe und kompakte Zeilen. */
export async function zeichenBox(id: string): Promise<ZeichenBox> {
  const vorhanden = boxCache.get(id);
  if (vorhanden) return vorhanden;
  let box: ZeichenBox = { y0: 0, y1: 1 };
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
    const g = messSvg.firstElementChild as SVGGraphicsElement | null;
    const b = g?.getBBox();
    if (b && b.height > 0) box = { y0: Math.max(0, b.y / 256), y1: Math.min(1, (b.y + b.height) / 256) };
  } catch {
    /* Standardbox */
  }
  boxCache.set(id, box);
  return box;
}

function r3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
